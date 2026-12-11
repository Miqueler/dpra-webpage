-- Lootboxes and hats.
--
-- A lootbox costs 100 DPRA coins and holds one hat, of a rarity drawn by
-- weight. A hat the citizen already has is a duplicate: it pays back coins
-- by its rarity. Hats are found only in lootboxes, and a citizen may wear
-- one on their profile picture. Each hat's drawing is in public/hats and its
-- name in the site's messages (src/lib/cosmetics/hats.ts).

-- ---------------------------------------------------------------------------
-- hat_rarities and hats
-- ---------------------------------------------------------------------------
create table if not exists public.hat_rarities (
  rarity text primary key,
  -- Relative chance a lootbox holds a hat of this rarity.
  weight integer not null check (weight > 0),
  -- Coins paid for a duplicate.
  dupe_coins integer not null check (dupe_coins >= 0)
);

alter table public.hat_rarities enable row level security;

create policy "anyone reads the rarities"
  on public.hat_rarities for select
  to anon, authenticated
  using (true);

insert into public.hat_rarities (rarity, weight, dupe_coins) values
  ('common', 60, 25),
  ('rare', 28, 50),
  ('epic', 10, 100),
  ('legendary', 2, 250)
on conflict (rarity) do update set weight = excluded.weight, dupe_coins = excluded.dupe_coins;

create table if not exists public.hats (
  id text primary key,
  rarity text not null references public.hat_rarities (rarity)
);

alter table public.hats enable row level security;

create policy "anyone reads the hats"
  on public.hats for select
  to anon, authenticated
  using (true);

insert into public.hats (id, rarity) values
  ('billed-cap', 'common'),
  ('winter-hat', 'common'),
  ('party-hat', 'common'),
  ('propeller-beanie', 'common'),
  ('chef-toque', 'common'),
  ('graduate-cap', 'common'),
  ('skimmer-hat', 'common'),
  ('mining-helmet', 'common'),
  ('ushanka', 'rare'),
  ('phrygian-cap', 'rare'),
  ('fedora', 'rare'),
  ('western-hat', 'rare'),
  ('sombrero', 'rare'),
  ('pirate-hat', 'rare'),
  ('santa-hat', 'rare'),
  ('top-hat', 'epic'),
  ('magic-hat', 'epic'),
  ('pointy-hat', 'epic'),
  ('viking-helmet', 'epic'),
  ('jester-hat', 'epic'),
  ('imperial-crown', 'legendary'),
  ('laurel-crown', 'legendary'),
  ('astronaut-helmet', 'legendary')
on conflict (id) do update set rarity = excluded.rarity;

-- ---------------------------------------------------------------------------
-- citizen_hats — the hats each citizen has, and the one they wear
-- ---------------------------------------------------------------------------
create table if not exists public.citizen_hats (
  user_id uuid not null references public.profiles (id) on delete cascade,
  hat text not null references public.hats (id),
  -- How many times it came out of a lootbox; all but the first paid coins.
  copies integer not null default 1 check (copies >= 1),
  equipped boolean not null default false,
  acquired_at timestamptz not null default now(),
  primary key (user_id, hat)
);

-- One hat at a time.
create unique index if not exists citizen_hats_one_equipped_idx
  on public.citizen_hats (user_id)
  where equipped;

alter table public.citizen_hats enable row level security;

-- A citizen sees all their hats, and the hat everyone else is wearing, as
-- everyone sees each other's profile picture.
create policy "citizens read their hats and the ones worn"
  on public.citizen_hats for select
  to authenticated
  using (user_id = auth.uid() or equipped);

-- No insert/update/delete policies: written only by the functions below.

-- New reasons in the ledger.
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
    'hat_duplicate'
  )
);

-- ---------------------------------------------------------------------------
-- open_lootbox — buy a lootbox and open it
-- ---------------------------------------------------------------------------
create or replace function public.open_lootbox()
returns table (hat text, rarity text, duplicate boolean, refund integer)
language plpgsql
security definer
set search_path = public
as $$
-- The returned columns share names with citizen_hats' columns.
#variable_conflict use_column
declare
  price constant integer := 100;
  balance integer;
  roll double precision;
  drawn_rarity text;
  drawn_hat text;
  refund_coins integer := 0;
  copies_now integer;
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

  -- A rarity by weight, then any hat of it.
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
  values (auth.uid(), drawn_hat)
  on conflict (user_id, hat) do update set copies = ch.copies + 1
  returning ch.copies into copies_now;

  if copies_now > 1 then
    select dupe_coins into refund_coins from public.hat_rarities where hat_rarities.rarity = drawn_rarity;
    insert into public.coin_transactions (user_id, amount, reason, note)
    values (auth.uid(), refund_coins, 'hat_duplicate', drawn_hat);
    update public.profiles set coins = coins + refund_coins where id = auth.uid();
  end if;

  return query select drawn_hat, drawn_rarity, copies_now > 1, refund_coins;
end;
$$;

revoke execute on function public.open_lootbox() from public, anon;
grant execute on function public.open_lootbox() to authenticated;

-- ---------------------------------------------------------------------------
-- equip_hat — wear a hat the citizen has, or none (null)
-- ---------------------------------------------------------------------------
create or replace function public.equip_hat(hat_id text)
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
    select 1 from public.citizen_hats where user_id = auth.uid() and hat = hat_id
  ) then
    raise exception 'not_owned';
  end if;

  update public.citizen_hats set equipped = false where user_id = auth.uid() and equipped;
  if hat_id is not null then
    update public.citizen_hats set equipped = true where user_id = auth.uid() and hat = hat_id;
  end if;
end;
$$;

revoke execute on function public.equip_hat(text) from public, anon;
grant execute on function public.equip_hat(text) to authenticated;
