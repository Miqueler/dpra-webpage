-- Gifts: a citizen buys a lootbox for another citizen, who opens it for free
-- whenever they like. Admins can also gift lootboxes (free of charge), hats
-- and achievements from the admin panel.
--
-- Gifting a first lootbox earns the "good-friend" achievement, and gifting
-- twenty earns "good-friend-20". Gifts from admins count for neither.
--
-- Safe to run again: a run that stopped halfway is finished by running the
-- whole file once more.

-- ---------------------------------------------------------------------------
-- lootbox_gifts — crates waiting to be opened by the citizen they were given to
-- ---------------------------------------------------------------------------
create table if not exists public.lootbox_gifts (
  id uuid primary key default gen_random_uuid(),
  recipient uuid not null references public.profiles (id) on delete cascade,
  -- Null if the sender's account was deleted.
  sender uuid references public.profiles (id) on delete set null,
  -- Given by an admin, free of charge.
  from_admin boolean not null default false,
  created_at timestamptz not null default now(),
  opened_at timestamptz
);

create index if not exists lootbox_gifts_recipient_idx
  on public.lootbox_gifts (recipient)
  where opened_at is null;
create index if not exists lootbox_gifts_sender_idx on public.lootbox_gifts (sender);

alter table public.lootbox_gifts enable row level security;

drop policy if exists "citizens read the gifts they sent or received" on public.lootbox_gifts;
create policy "citizens read the gifts they sent or received"
  on public.lootbox_gifts for select
  to authenticated
  using (recipient = auth.uid() or sender = auth.uid());

drop policy if exists "admins read every gift" on public.lootbox_gifts;
create policy "admins read every gift"
  on public.lootbox_gifts for select
  to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin));

-- No insert/update/delete policies: written only by the functions below.

-- Admins see every citizen's hats, to gift the ones they lack.
drop policy if exists "admins read every hat collection" on public.citizen_hats;
create policy "admins read every hat collection"
  on public.citizen_hats for select
  to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin));

-- The two achievements for gifting.
insert into public.stickers (id, price) values
  ('good-friend', null),
  ('good-friend-20', null)
on conflict (id) do update set price = excluded.price;

-- An achievement can now come from an admin.
alter table public.citizen_stickers drop constraint if exists citizen_stickers_source_check;
alter table public.citizen_stickers add constraint citizen_stickers_source_check
  check (source in ('earned', 'shop', 'gift'));

-- Buying a crate for someone else is a new reason in the ledger.
alter table public.coin_transactions drop constraint if exists coin_transactions_reason_check;
alter table public.coin_transactions add constraint coin_transactions_reason_check check (
  reason in (
    'signup_bonus',
    'daily_bonus',
    'invite_bonus',
    'admin_grant',
    'event_grant',
    'roll_purchase',
    'game_reward',
    'streak_bonus',
    'sticker_purchase',
    'lootbox_purchase',
    'hat_duplicate',
    'lootbox_gift'
  )
);

-- ---------------------------------------------------------------------------
-- draw_hat — a random hat into a citizen's collection (internal)
-- ---------------------------------------------------------------------------
-- What opening a crate does once it is paid for: a rarity by weight, then any
-- hat of it; a duplicate pays its refund.
create or replace function public.draw_hat(target_user uuid)
returns table (hat text, rarity text, duplicate boolean, refund integer)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  roll double precision;
  drawn_rarity text;
  drawn_hat text;
  refund_coins integer := 0;
  copies_now integer;
begin
  roll := random() * (select sum(weight) from public.hat_rarities);
  select r.rarity into drawn_rarity
  from (
    select hr.rarity, sum(hr.weight) over (order by hr.weight desc, hr.rarity) as reach
    from public.hat_rarities hr
  ) r
  where r.reach > roll
  order by r.reach
  limit 1;

  select h.id into drawn_hat
  from public.hats h
  where h.rarity = drawn_rarity
  order by random()
  limit 1;

  insert into public.citizen_hats as ch (user_id, hat)
  values (target_user, drawn_hat)
  on conflict (user_id, hat) do update set copies = ch.copies + 1
  returning ch.copies into copies_now;

  if copies_now > 1 then
    select dupe_coins into refund_coins from public.hat_rarities where hat_rarities.rarity = drawn_rarity;
    insert into public.coin_transactions (user_id, amount, reason, note)
    values (target_user, refund_coins, 'hat_duplicate', drawn_hat);
    update public.profiles set coins = coins + refund_coins where id = target_user;
  end if;

  return query select drawn_hat, drawn_rarity, copies_now > 1, refund_coins;
end;
$$;

revoke execute on function public.draw_hat(uuid) from public, anon, authenticated;

-- open_lootbox, now drawing through draw_hat.
create or replace function public.open_lootbox()
returns table (hat text, rarity text, duplicate boolean, refund integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  price constant integer := 100;
  balance integer;
begin
  if auth.uid() is null then
    raise exception 'Only citizens may open lootboxes, comrade.';
  end if;

  -- Locked, so two lootboxes opened at once cannot spend the same coins.
  select coins into balance from public.profiles where id = auth.uid() for update;
  if balance < price then
    raise exception 'insufficient_coins';
  end if;

  insert into public.coin_transactions (user_id, amount, reason)
  values (auth.uid(), -price, 'lootbox_purchase');
  update public.profiles set coins = coins - price where id = auth.uid();

  return query select * from public.draw_hat(auth.uid());
end;
$$;

-- ---------------------------------------------------------------------------
-- gift_lootbox — buy a crate for another citizen
-- ---------------------------------------------------------------------------
-- Returns the achievements the gift has just earned the sender.
create or replace function public.gift_lootbox(recipient_username text)
returns setof text
language plpgsql
security definer
set search_path = public
as $$
declare
  price constant integer := 100;
  balance integer;
  target uuid;
  sent integer;
begin
  if auth.uid() is null then
    raise exception 'Only citizens may give gifts, comrade.';
  end if;

  select id into target from public.profiles where lower(username) = lower(trim(recipient_username));
  if target is null then
    raise exception 'unknown_citizen';
  end if;
  if target = auth.uid() then
    raise exception 'gift_to_self';
  end if;

  -- Locked, so two gifts sent at once cannot spend the same coins.
  select coins into balance from public.profiles where id = auth.uid() for update;
  if balance < price then
    raise exception 'insufficient_coins';
  end if;

  insert into public.coin_transactions (user_id, amount, reason, note)
  values (auth.uid(), -price, 'lootbox_gift', (select username from public.profiles where id = target));
  update public.profiles set coins = coins - price where id = auth.uid();

  insert into public.lootbox_gifts (recipient, sender) values (target, auth.uid());

  select count(*) into sent from public.lootbox_gifts where sender = auth.uid() and not from_admin;
  return query
    insert into public.citizen_stickers (user_id, sticker, source)
    select auth.uid(), s.id, 'earned'
    from (values ('good-friend', 1), ('good-friend-20', 20)) as s (id, needed)
    where sent >= s.needed
    on conflict (user_id, sticker) do nothing
    returning sticker;
end;
$$;

revoke execute on function public.gift_lootbox(text) from public, anon;
grant execute on function public.gift_lootbox(text) to authenticated;

-- ---------------------------------------------------------------------------
-- open_gift_lootbox — open the oldest crate a citizen was given
-- ---------------------------------------------------------------------------
create or replace function public.open_gift_lootbox()
returns table (hat text, rarity text, duplicate boolean, refund integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  gift uuid;
begin
  if auth.uid() is null then
    raise exception 'Only citizens may open lootboxes, comrade.';
  end if;

  -- Locked and skipped, so two opened at once cannot open the same crate.
  select g.id into gift
  from public.lootbox_gifts g
  where g.recipient = auth.uid() and g.opened_at is null
  order by g.created_at
  limit 1
  for update skip locked;
  if gift is null then
    raise exception 'no_gift';
  end if;

  update public.lootbox_gifts set opened_at = now() where id = gift;
  return query select * from public.draw_hat(auth.uid());
end;
$$;

revoke execute on function public.open_gift_lootbox() from public, anon;
grant execute on function public.open_gift_lootbox() to authenticated;

-- ---------------------------------------------------------------------------
-- Admin gifts: lootboxes, hats and achievements, free of charge
-- ---------------------------------------------------------------------------
create or replace function public.admin_gift_lootboxes(target_user uuid, how_many integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'Only the Commissariat may hand out crates.';
  end if;
  if how_many is null or how_many < 1 or how_many > 100 then
    raise exception 'invalid_amount';
  end if;
  if not exists (select 1 from public.profiles where id = target_user) then
    raise exception 'unknown_citizen';
  end if;

  insert into public.lootbox_gifts (recipient, sender, from_admin)
  select target_user, auth.uid(), true
  from generate_series(1, how_many);
end;
$$;

revoke execute on function public.admin_gift_lootboxes(uuid, integer) from public, anon;
grant execute on function public.admin_gift_lootboxes(uuid, integer) to authenticated;

-- A hat the citizen already has is refused, rather than counted as a copy.
create or replace function public.admin_give_hat(target_user uuid, hat_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'Only the Commissariat may hand out hats.';
  end if;
  if not exists (select 1 from public.hats where id = hat_id) then
    raise exception 'unknown_hat';
  end if;

  insert into public.citizen_hats (user_id, hat) values (target_user, hat_id)
  on conflict (user_id, hat) do nothing;
  if not found then
    raise exception 'already_owned';
  end if;
end;
$$;

revoke execute on function public.admin_give_hat(uuid, text) from public, anon;
grant execute on function public.admin_give_hat(uuid, text) to authenticated;

-- Any achievement, shop ones included.
create or replace function public.admin_give_sticker(target_user uuid, sticker_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'Only the Commissariat may hand out achievements.';
  end if;
  if not exists (select 1 from public.stickers where id = sticker_id) then
    raise exception 'unknown_sticker';
  end if;

  insert into public.citizen_stickers (user_id, sticker, source) values (target_user, sticker_id, 'gift')
  on conflict (user_id, sticker) do nothing;
  if not found then
    raise exception 'already_owned';
  end if;
end;
$$;

revoke execute on function public.admin_give_sticker(uuid, text) from public, anon;
grant execute on function public.admin_give_sticker(uuid, text) to authenticated;
