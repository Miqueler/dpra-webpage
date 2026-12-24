-- The Hat Exchange: crafting and a market for hats (guide/PROP.md).
--
-- Crafting burns three spare copies of hats of one rarity for a new hat: with
-- some chance one of the next rarity up, otherwise another of the same one. A
-- citizen never burns the last copy of a hat.
--
-- The market lets citizens list a copy of a hat for a price, which may be
-- negative: then the seller pays the buyer to take it. A listed copy leaves
-- the seller's collection until it is bought or withdrawn, and a negative
-- price is paid when the hat is listed, so the buyer is sure to get it.
--
-- Both close with the 'hat_exchange' switch on the admin page.

-- ---------------------------------------------------------------------------
-- Crafting odds, kept out of sight like the crates' odds
-- ---------------------------------------------------------------------------
alter table public.hat_rarities
  add column if not exists crafts_into text references public.hat_rarities (rarity),
  add column if not exists craft_chance double precision
    check (craft_chance is null or (craft_chance > 0 and craft_chance <= 1));

update public.hat_rarities set crafts_into = 'rare', craft_chance = 0.4 where rarity = 'common';
update public.hat_rarities set crafts_into = 'epic', craft_chance = 0.3 where rarity = 'rare';
update public.hat_rarities set crafts_into = 'legendary', craft_chance = 0.2 where rarity = 'epic';
update public.hat_rarities set crafts_into = null, craft_chance = null where rarity = 'legendary';

-- ---------------------------------------------------------------------------
-- The ledger and the feature switch
-- ---------------------------------------------------------------------------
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
    'lootbox_gift',
    'stock_purchase',
    'stock_sale',
    -- Coins moved by buying a hat: paid, or received for a negative price.
    'hat_purchase',
    -- Coins a seller receives when their hat is bought.
    'hat_sale',
    -- A negative price paid when listing, or given back when withdrawing.
    'hat_listing'
  )
);

alter table public.feature_switches drop constraint if exists feature_switches_feature_check;
-- 'api' is from 0041, listed here too so this file can still run again once
-- that switch exists.
alter table public.feature_switches add constraint feature_switches_feature_check check (
  feature in (
    'newspeak', 'interrogation', 'quota', 'shop', 'lootboxes', 'gifting', 'daily_bonus', 'market',
    'hat_exchange', 'api'
  )
);
insert into public.feature_switches (feature) values ('hat_exchange') on conflict (feature) do nothing;

-- ---------------------------------------------------------------------------
-- hat_listings
-- ---------------------------------------------------------------------------
create table if not exists public.hat_listings (
  id uuid primary key default gen_random_uuid(),
  seller uuid not null references public.profiles (id) on delete cascade,
  hat text not null references public.hats (id),
  -- Coins the buyer pays the seller; negative when the seller pays the buyer.
  price integer not null check (price between -1000 and 10000),
  created_at timestamptz not null default now()
);

create index if not exists hat_listings_created_at_idx on public.hat_listings (created_at desc);
create index if not exists hat_listings_seller_idx on public.hat_listings (seller);

alter table public.hat_listings enable row level security;

drop policy if exists "citizens see the hat market" on public.hat_listings;
create policy "citizens see the hat market"
  on public.hat_listings for select
  to authenticated
  using (true);

-- No write policies: written only by the functions below.

-- Gives a citizen a copy of a hat: a new hat, or one more copy. No coins are
-- paid for a copy the citizen already has: that is only for crates.
create or replace function public.add_hat_copy(target_user uuid, hat_id text)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.citizen_hats as ch (user_id, hat) values (target_user, hat_id)
  on conflict (user_id, hat) do update set copies = ch.copies + 1;
$$;

revoke execute on function public.add_hat_copy(uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- craft_hats — burn three spare copies of one rarity for a new hat
-- ---------------------------------------------------------------------------
-- hat_ids may name the same hat more than once, as long as the citizen keeps
-- at least one copy of it.
create or replace function public.craft_hats(hat_ids text[])
returns table (crafted_hat text, crafted_rarity text, upgraded boolean)
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  source_rarity text;
  target_rarity text;
  chance double precision;
  burned record;
  went_up boolean;
  drawn text;
begin
  if me is null then
    raise exception 'Only citizens may craft hats, comrade.';
  end if;
  if not public.feature_enabled('hat_exchange') then
    raise exception 'feature_disabled';
  end if;
  if hat_ids is null or cardinality(hat_ids) <> 3 then
    raise exception 'craft_needs_three';
  end if;

  -- One rarity for all three, and one with a rarity above it.
  if (select count(distinct h.rarity) from public.hats h where h.id = any (hat_ids)) <> 1
    or (select count(*) from unnest(hat_ids) i where not exists (select 1 from public.hats h where h.id = i)) > 0
  then
    raise exception 'craft_same_rarity';
  end if;
  select h.rarity, r.crafts_into, r.craft_chance into source_rarity, target_rarity, chance
  from public.hats h join public.hat_rarities r on r.rarity = h.rarity
  where h.id = hat_ids[1];
  if target_rarity is null then
    raise exception 'craft_top_rarity';
  end if;

  -- Locked, so two crafts sent at once cannot burn the same copies.
  perform 1 from public.citizen_hats ch where ch.user_id = me and ch.hat = any (hat_ids) for update;
  for burned in select i as hat, count(*)::integer as n from unnest(hat_ids) i group by i loop
    update public.citizen_hats ch set copies = ch.copies - burned.n
    where ch.user_id = me and ch.hat = burned.hat and ch.copies > burned.n;
    if not found then
      raise exception 'craft_no_spares';
    end if;
  end loop;

  went_up := random() < chance;
  select h.id into drawn
  from public.hats h
  where h.rarity = case when went_up then target_rarity else source_rarity end
  order by random()
  limit 1;

  perform public.add_hat_copy(me, drawn);
  return query select drawn, case when went_up then target_rarity else source_rarity end, went_up;
end;
$$;

revoke execute on function public.craft_hats(text[]) from public, anon;
grant execute on function public.craft_hats(text[]) to authenticated;

-- ---------------------------------------------------------------------------
-- list_hat — put a copy of a hat on the market
-- ---------------------------------------------------------------------------
create or replace function public.list_hat(hat_id text, asking integer)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  balance integer;
  left_copies integer;
  listing uuid;
begin
  if me is null then
    raise exception 'Only citizens may sell hats, comrade.';
  end if;
  if not public.feature_enabled('hat_exchange') then
    raise exception 'feature_disabled';
  end if;
  if asking is null or asking < -1000 or asking > 10000 then
    raise exception 'invalid_price';
  end if;
  if (select count(*) from public.hat_listings l where l.seller = me) >= 10 then
    raise exception 'too_many_listings';
  end if;

  -- Locked, so the same coins and copies cannot be listed twice at once.
  select coins into balance from public.profiles where id = me for update;

  select ch.copies into left_copies
  from public.citizen_hats ch where ch.user_id = me and ch.hat = hat_id
  for update;
  if left_copies is null then
    raise exception 'not_owned';
  end if;
  -- The last copy leaves the collection, and comes off the citizen's head.
  if left_copies = 1 then
    delete from public.citizen_hats ch where ch.user_id = me and ch.hat = hat_id;
  else
    update public.citizen_hats ch set copies = ch.copies - 1 where ch.user_id = me and ch.hat = hat_id;
  end if;

  if asking < 0 then
    if balance < -asking then
      raise exception 'insufficient_coins';
    end if;
    insert into public.coin_transactions (user_id, amount, reason, note)
    values (me, asking, 'hat_listing', hat_id);
    update public.profiles set coins = coins + asking where id = me;
  end if;

  insert into public.hat_listings (seller, hat, price) values (me, hat_id, asking)
  returning id into listing;
  return listing;
end;
$$;

revoke execute on function public.list_hat(text, integer) from public, anon;
grant execute on function public.list_hat(text, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- withdraw_hat_listing — take a listing back (its seller, or an admin)
-- ---------------------------------------------------------------------------
-- The copy goes back to the seller, and so does a negative price. Works while
-- the exchange is closed, so nobody's hat is stuck on the market.
create or replace function public.withdraw_hat_listing(listing_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  removed public.hat_listings;
begin
  if me is null then
    raise exception 'Only citizens may withdraw listings, comrade.';
  end if;

  delete from public.hat_listings l
  where l.id = listing_id
    and (l.seller = me or exists (select 1 from public.profiles p where p.id = me and p.is_admin))
  returning * into removed;
  if removed.id is null then
    raise exception 'unknown_listing';
  end if;

  perform public.add_hat_copy(removed.seller, removed.hat);
  if removed.price < 0 then
    insert into public.coin_transactions (user_id, amount, reason, note)
    values (removed.seller, -removed.price, 'hat_listing', removed.hat);
    update public.profiles set coins = coins - removed.price where id = removed.seller;
  end if;
end;
$$;

revoke execute on function public.withdraw_hat_listing(uuid) from public, anon;
grant execute on function public.withdraw_hat_listing(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- buy_hat — buy a listed hat
-- ---------------------------------------------------------------------------
-- Returns the hat. A negative price is paid to the buyer from what the seller
-- paid when listing it.
create or replace function public.buy_hat(listing_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  balance integer;
  bought public.hat_listings;
begin
  if me is null then
    raise exception 'Only citizens may buy hats, comrade.';
  end if;
  if not public.feature_enabled('hat_exchange') then
    raise exception 'feature_disabled';
  end if;

  -- Locked, so two purchases sent at once cannot spend the same coins.
  select coins into balance from public.profiles where id = me for update;

  -- Taken off the market at once, so only one buyer gets it.
  delete from public.hat_listings l where l.id = listing_id and l.seller <> me
  returning * into bought;
  if bought.id is null then
    if exists (select 1 from public.hat_listings l where l.id = listing_id) then
      raise exception 'own_listing';
    end if;
    raise exception 'unknown_listing';
  end if;

  if bought.price > 0 then
    if balance < bought.price then
      raise exception 'insufficient_coins';
    end if;
    insert into public.coin_transactions (user_id, amount, reason, note)
    values (me, -bought.price, 'hat_purchase', bought.hat),
           (bought.seller, bought.price, 'hat_sale', bought.hat);
    update public.profiles set coins = coins - bought.price where id = me;
    update public.profiles set coins = coins + bought.price where id = bought.seller;
  elsif bought.price < 0 then
    insert into public.coin_transactions (user_id, amount, reason, note)
    values (me, -bought.price, 'hat_purchase', bought.hat);
    update public.profiles set coins = coins - bought.price where id = me;
  end if;

  perform public.add_hat_copy(me, bought.hat);
  return bought.hat;
end;
$$;

revoke execute on function public.buy_hat(uuid) from public, anon;
grant execute on function public.buy_hat(uuid) to authenticated;
