-- Nineteen more stickers, across the Five-Year Plan, the Interrogation,
-- Newspeak, the stock market, hats and Operation Sticker Takeover.
-- src/lib/cosmetics/catalog.ts has how each looks; src/lib/cosmetics/earn.ts
-- computes the ones a daily or practice game's own moves decide (quota,
-- interrogation, newspeak). The rest depend on state only the database
-- has — a citizen's whole collection, their market trades, every company
-- they hold — so they are awarded here, the same way 0018's streak and
-- ATZAR stickers are.

insert into public.stickers (id, price) values
  ('practice-quota-exact', null),
  ('practice-quota-only-extra', null),
  ('practice-newspeak-long-quick', null),
  ('interrogation-longshot', null),
  ('market-all-companies', null),
  ('market-profit-100', null),
  ('market-profit-1000', null),
  ('market-profit-1000000', null),
  ('hat-common', null),
  ('hat-rare', null),
  ('hat-epic', null),
  ('hat-legendary', null),
  ('hat-special', null),
  ('hat-special-legendary', null),
  ('hat-collection', null),
  ('hat-buy', null),
  ('hat-sell', null),
  ('hat-craft', null),
  ('territory-sticker', null)
on conflict (id) do update set price = excluded.price;

-- ---------------------------------------------------------------------------
-- add_hat_copy — now awards for the hat's rarity, and for a full collection
-- ---------------------------------------------------------------------------
-- Every way a citizen gains a hat (crafting, buying, an admin grant or a
-- gift) already goes through this one function, so it is the one place that
-- needs to know about rarity and collection stickers. Its signature stays
-- `returns void`, unchanged from 0031: migrations from 0026 on must still
-- work if pasted a second time, and 0031's own copy of this function (with
-- the old body) would fail to re-apply over a changed return type. A crate
-- draw (draw_finished_hat, below) needs its own copy count for the duplicate
-- refund, so it keeps doing its own insert rather than calling this.
create or replace function public.add_hat_copy(target_user uuid, hat_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  hat_rarity text;
  owned_count integer;
  total_count integer;
begin
  insert into public.citizen_hats as ch (user_id, hat) values (target_user, hat_id)
  on conflict (user_id, hat) do update set copies = ch.copies + 1;

  select rarity into hat_rarity from public.hats where id = hat_id;
  if hat_rarity is not null then
    perform public.award_stickers(target_user, array['hat-' || hat_rarity]);
  end if;

  select count(*) into owned_count from public.citizen_hats where user_id = target_user;
  select count(*) into total_count from public.hats;
  if owned_count = total_count then
    perform public.award_stickers(target_user, array['hat-collection']);
  end if;
end;
$$;

revoke execute on function public.add_hat_copy(uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- draw_finished_hat — now awards rarity, collection and finish stickers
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

  if new_finish then
    perform public.award_stickers(target_user, array['hat-special']);
    if drawn_rarity = 'legendary' then
      perform public.award_stickers(target_user, array['hat-special-legendary']);
    end if;
  end if;

  insert into public.citizen_hats as ch (user_id, hat)
  values (target_user, drawn_hat)
  on conflict (user_id, hat) do update set copies = ch.copies + 1
  returning ch.copies into copies_now;

  -- Same rarity and collection check as add_hat_copy, duplicated here since
  -- this insert can't go through it without losing the copy count above.
  perform public.award_stickers(target_user, array['hat-' || drawn_rarity]);
  if (select count(*) from public.citizen_hats where user_id = target_user) = (select count(*) from public.hats) then
    perform public.award_stickers(target_user, array['hat-collection']);
  end if;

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

-- ---------------------------------------------------------------------------
-- craft_hats — now awards for crafting
-- ---------------------------------------------------------------------------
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
  perform public.award_stickers(me, array['hat-craft']);
  return query select drawn, case when went_up then target_rarity else source_rarity end, went_up;
end;
$$;

revoke execute on function public.craft_hats(text[]) from public, anon;
grant execute on function public.craft_hats(text[]) to authenticated;

-- ---------------------------------------------------------------------------
-- buy_hat — now awards the buyer and the seller
-- ---------------------------------------------------------------------------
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
  perform public.award_stickers(me, array['hat-buy']);
  perform public.award_stickers(bought.seller, array['hat-sell']);
  return bought.hat;
end;
$$;

revoke execute on function public.buy_hat(uuid) from public, anon;
grant execute on function public.buy_hat(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- post_sticker_spot — now awards for putting a sticker up
-- ---------------------------------------------------------------------------
create or replace function public.post_sticker_spot(
  photo text,
  lat double precision,
  lng double precision,
  accuracy real default null,
  stickers integer default 1
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  me public.profiles;
  new_id uuid;
begin
  select * into me from public.profiles where id = auth.uid();
  if not found then
    raise exception 'Only citizens may report sticker spots.';
  end if;

  if photo is null or split_part(photo, '/', 1) <> me.id::text
    or not exists (
      select 1 from storage.objects o
      where o.bucket_id = 'sticker-photos' and o.name = photo
    )
  then
    raise exception 'Upload the photo before reporting the spot.';
  end if;

  insert into public.sticker_spots
    (user_id, author_username, photo_path, latitude, longitude, accuracy_m, sticker_count)
  values
    (me.id, me.username, photo, lat, lng, accuracy, coalesce(stickers, 1))
  returning id into new_id;

  perform public.award_stickers(me.id, array['territory-sticker']);

  return new_id;
exception
  when unique_violation then
    raise exception 'That photo is already on the map.';
  when check_violation or not_null_violation then
    raise exception 'A spot needs a valid location and between 1 and 500 stickers.';
end;
$$;

-- ---------------------------------------------------------------------------
-- market_trade_achievements — a stock milestone, or a share of every company
-- ---------------------------------------------------------------------------
-- Profit is the same sum market_leaderboard() (0029) reports: coins from
-- sales, minus coins spent on purchases, plus what selling every holding
-- would bring in now. Checked after every trade, since either a purchase or
-- a sale can cross a milestone.
create or replace function public.market_trade_achievements()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  profit integer;
  owned_companies integer;
  total_companies integer;
begin
  select round(
    coalesce((select -sum(t.coins) from public.market_trades t where t.user_id = new.user_id), 0)
    + coalesce((
        select sum(floor(c.price * (c.depth / c.listing_price) * (1 - exp(-h.shares / (c.depth / c.listing_price))) * 0.99))
        from public.market_holdings h
        join public.market_companies c on c.symbol = h.symbol
        where h.user_id = new.user_id
      ), 0)
  )::integer into profit;

  if profit >= 1000000 then
    perform public.award_stickers(new.user_id, array['market-profit-100', 'market-profit-1000', 'market-profit-1000000']);
  elsif profit >= 1000 then
    perform public.award_stickers(new.user_id, array['market-profit-100', 'market-profit-1000']);
  elsif profit >= 100 then
    perform public.award_stickers(new.user_id, array['market-profit-100']);
  end if;

  -- A buy can complete the set; a sale never can.
  if new.shares > 0 then
    select count(distinct symbol) into owned_companies from public.market_holdings where user_id = new.user_id;
    select count(*) into total_companies from public.market_companies;
    if owned_companies = total_companies then
      perform public.award_stickers(new.user_id, array['market-all-companies']);
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists market_trade_achievements on public.market_trades;
create trigger market_trade_achievements
  after insert on public.market_trades
  for each row execute function public.market_trade_achievements();
