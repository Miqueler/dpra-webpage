-- Hat finishes: a crate now and then holds a rarer version of its hat.
--
--   shiny     0.6% of crates
--   golden    0.3%
--   official  0.1%, with the DPRA's emblem on it
--
-- One crate in a hundred, together. A finish belongs to the citizen who found
-- it, for that hat: they can wear the hat plain or with any finish they have
-- found for it. Finishes are not sold or burned; the hat itself still is.
--
-- A finish the citizen already has for that hat is a duplicate, and pays the
-- hat's duplicate coins times the finish's multiplier.
--
-- The crate's own functions keep what they return, so that migrations
-- 0019-0026 still run again: open_crate() and open_gift_crate() return the
-- same and the finish too, and the site uses those.

create table if not exists public.hat_finishes (
  id text primary key,
  -- Chance out of 100 that a crate's hat comes with this finish.
  weight double precision not null check (weight > 0),
  -- A duplicate finish pays the hat's duplicate coins times this.
  dupe_multiplier integer not null check (dupe_multiplier >= 1)
);

alter table public.hat_finishes enable row level security;

drop policy if exists "anyone reads the finishes" on public.hat_finishes;
create policy "anyone reads the finishes"
  on public.hat_finishes for select
  to anon, authenticated
  using (true);

insert into public.hat_finishes (id, weight, dupe_multiplier) values
  ('shiny', 0.6, 3),
  ('golden', 0.3, 5),
  ('official', 0.1, 10)
on conflict (id) do update
set weight = excluded.weight, dupe_multiplier = excluded.dupe_multiplier;

-- The finishes each citizen has found, for each hat.
create table if not exists public.citizen_hat_finishes (
  user_id uuid not null references public.profiles (id) on delete cascade,
  hat text not null references public.hats (id),
  finish text not null references public.hat_finishes (id),
  acquired_at timestamptz not null default now(),
  primary key (user_id, hat, finish)
);

alter table public.citizen_hat_finishes enable row level security;

drop policy if exists "citizens read their own finishes" on public.citizen_hat_finishes;
create policy "citizens read their own finishes"
  on public.citizen_hat_finishes for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "admins read every finish" on public.citizen_hat_finishes;
create policy "admins read every finish"
  on public.citizen_hat_finishes for select
  to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin));

-- No write policies: written only by the functions below.

-- The finish the hat is worn with; null for plain. Seen by everyone, like the
-- worn hat itself.
alter table public.citizen_hats
  add column if not exists finish text references public.hat_finishes (id);

-- ---------------------------------------------------------------------------
-- draw_finished_hat — a random hat, maybe with a finish (internal)
-- ---------------------------------------------------------------------------
create or replace function public.draw_finished_hat(target_user uuid)
returns table (hat text, rarity text, duplicate boolean, refund integer, finish text)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  roll double precision;
  drawn_rarity text;
  drawn_hat text;
  drawn_finish text;
  new_finish boolean := false;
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

  -- Out of 100: most of the time past every finish, and so plain.
  roll := random() * 100;
  select f.id into drawn_finish
  from (
    select hf.id, sum(hf.weight) over (order by hf.weight desc, hf.id) as reach
    from public.hat_finishes hf
  ) f
  where f.reach > roll
  order by f.reach
  limit 1;

  if drawn_finish is not null then
    insert into public.citizen_hat_finishes (user_id, hat, finish)
    values (target_user, drawn_hat, drawn_finish)
    on conflict do nothing;
    new_finish := found;
  end if;

  insert into public.citizen_hats as ch (user_id, hat)
  values (target_user, drawn_hat)
  on conflict (user_id, hat) do update set copies = ch.copies + 1
  returning ch.copies into copies_now;

  -- A new finish is never a duplicate, even on a hat the citizen has.
  if copies_now > 1 and not new_finish then
    select hr.dupe_coins * coalesce((select hf.dupe_multiplier from public.hat_finishes hf where hf.id = drawn_finish), 1)
    into refund_coins
    from public.hat_rarities hr where hr.rarity = drawn_rarity;
    insert into public.coin_transactions (user_id, amount, reason, note)
    values (target_user, refund_coins, 'hat_duplicate', concat_ws(' ', drawn_hat, drawn_finish));
    update public.profiles set coins = coins + refund_coins where id = target_user;
  end if;

  return query select drawn_hat, drawn_rarity, copies_now > 1 and not new_finish, refund_coins, drawn_finish;
end;
$$;

revoke execute on function public.draw_finished_hat(uuid) from public, anon, authenticated;

-- draw_hat, as 0026 has it, now through draw_finished_hat: admin gifts and the
-- old crate functions find finishes too.
create or replace function public.draw_hat(target_user uuid)
returns table (hat text, rarity text, duplicate boolean, refund integer)
language sql
security definer
set search_path = public
as $$
  select d.hat, d.rarity, d.duplicate, d.refund from public.draw_finished_hat(target_user) d;
$$;

revoke execute on function public.draw_hat(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- open_crate / open_gift_crate — open_lootbox and open_gift_lootbox, with the finish
-- ---------------------------------------------------------------------------
create or replace function public.open_crate()
returns table (hat text, rarity text, duplicate boolean, refund integer, finish text)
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

  return query select * from public.draw_finished_hat(auth.uid());
end;
$$;

revoke execute on function public.open_crate() from public, anon;
grant execute on function public.open_crate() to authenticated;

create or replace function public.open_gift_crate()
returns table (hat text, rarity text, duplicate boolean, refund integer, finish text)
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
  return query select * from public.draw_finished_hat(auth.uid());
end;
$$;

revoke execute on function public.open_gift_crate() from public, anon;
grant execute on function public.open_gift_crate() to authenticated;

-- ---------------------------------------------------------------------------
-- wear_hat — wear a hat, plain or with a finish found for it, or none
-- ---------------------------------------------------------------------------
create or replace function public.wear_hat(hat_id text, finish_id text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Only citizens wear hats, comrade.';
  end if;
  if hat_id is not null and not exists (
    select 1 from public.citizen_hats ch where ch.user_id = auth.uid() and ch.hat = hat_id
  ) then
    raise exception 'not_owned';
  end if;
  if hat_id is not null and finish_id is not null and not exists (
    select 1 from public.citizen_hat_finishes f
    where f.user_id = auth.uid() and f.hat = hat_id and f.finish = finish_id
  ) then
    raise exception 'finish_not_owned';
  end if;

  update public.citizen_hats ch set equipped = false, finish = null where ch.user_id = auth.uid() and ch.equipped;
  if hat_id is not null then
    update public.citizen_hats ch set equipped = true, finish = finish_id
    where ch.user_id = auth.uid() and ch.hat = hat_id;
  end if;
end;
$$;

revoke execute on function public.wear_hat(text, text) from public, anon;
grant execute on function public.wear_hat(text, text) to authenticated;
