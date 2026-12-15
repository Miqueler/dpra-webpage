-- More coins for citizens (guide/PROP.md, "The coin supply").
--
-- Citizens spent coins faster than they could earn them: a crate costs 100¤
-- and an extra ATZAR roll 20¤, against about 70¤ a day for a citizen who did
-- everything. This raises what playing pays:
--
--   daily ration       10¤   → 20¤, plus 2¤ per day of streak after the first, up to 50¤
--   daily games        15¤/5¤ → 30¤/10¤ for solving/trying, once a game a day
--   practice           nothing → 2¤ per new puzzle solved, up to 10¤ a day
--   ATZAR              nothing → a prize for every roll by its tier, 0¤ to 300¤
--   duplicate hats     25/50/100/250¤ → 40/80/160/400¤ by rarity
--
-- Crates, rolls and the shop still take more than they give back on average:
-- coins still leave the Republic, just not faster than they come in.

-- ---------------------------------------------------------------------------
-- The ledger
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
    'hat_purchase',
    'hat_sale',
    'hat_listing',
    -- A practice puzzle solved.
    'practice_reward',
    -- The prize for an ATZAR roll's tier.
    'roll_prize'
  )
);

-- ---------------------------------------------------------------------------
-- current_streak — days in a row a citizen has been active, ending today
-- ---------------------------------------------------------------------------
-- As record_activity() counts them: a citizen not active today yet has a
-- streak of 0 here.
create or replace function public.current_streak(target_user uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::integer
  from (
    select (now() at time zone 'Europe/Madrid')::date - a.day as gap,
           row_number() over (order by a.day desc) - 1 as rn
    from public.activity_days a
    where a.user_id = target_user and a.day <= (now() at time zone 'Europe/Madrid')::date
  ) days
  where gap = rn;
$$;

revoke execute on function public.current_streak(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- The daily ration: 20¤, plus 2¤ per day of streak after the first, up to 50¤
-- ---------------------------------------------------------------------------
create or replace function public.claim_daily_bonus()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  already_claimed date;
  base constant integer := 20;
  per_day constant integer := 2;
  most constant integer := 50;
  bonus_amount integer;
begin
  select last_daily_bonus_at into already_claimed
  from public.profiles where id = auth.uid();

  if already_claimed = current_date then
    raise exception 'The daily bonus has already been distributed today, citizen.';
  end if;

  -- Claiming counts as today's activity, so today is in the streak.
  perform public.record_activity(auth.uid());
  bonus_amount := least(most, base + per_day * greatest(public.current_streak(auth.uid()) - 1, 0));

  insert into public.coin_transactions (user_id, amount, reason)
  values (auth.uid(), bonus_amount, 'daily_bonus');

  update public.profiles
  set coins = coins + bonus_amount, last_daily_bonus_at = current_date
  where id = auth.uid();

  return bonus_amount;
end;
$$;

-- ---------------------------------------------------------------------------
-- Daily games: 30¤ for solving, 10¤ for trying
-- ---------------------------------------------------------------------------
create or replace function public.reward_daily_game(
  target_user uuid,
  game_slug text,
  game_day date,
  won boolean
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  reward integer := case when won then 30 else 10 end;
begin
  insert into public.coin_transactions (user_id, amount, reason, note)
  values (target_user, reward, 'game_reward', game_slug || ' ' || game_day)
  on conflict (user_id, note) where reason = 'game_reward' do nothing;
  if not found then
    return 0;
  end if;

  update public.profiles set coins = coins + reward where id = target_user;
  return reward;
end;
$$;

revoke execute on function public.reward_daily_game(uuid, text, date, boolean)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Duplicate hats pay more
-- ---------------------------------------------------------------------------
update public.hat_rarities set dupe_coins = 40 where rarity = 'common';
update public.hat_rarities set dupe_coins = 80 where rarity = 'rare';
update public.hat_rarities set dupe_coins = 160 where rarity = 'epic';
update public.hat_rarities set dupe_coins = 400 where rarity = 'legendary';

-- ---------------------------------------------------------------------------
-- Practice: 2¤ per new puzzle solved, up to 10¤ a day
-- ---------------------------------------------------------------------------
-- record_practice_win() as in 0030, paying for a puzzle the first time it is
-- solved. The day is Barcelona's, like the games' own.
create or replace function public.record_practice_win(target_user uuid, game_slug text, puzzle_id text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  reward constant integer := 2;
  daily_most constant integer := 10;
  today_start timestamptz := ((now() at time zone 'Europe/Madrid')::date)::timestamp at time zone 'Europe/Madrid';
  paid_today integer;
  total integer;
begin
  insert into public.practice_wins (user_id, game, puzzle)
  values (target_user, game_slug, puzzle_id)
  on conflict do nothing;

  if found then
    -- Locked, so wins sent at once cannot pass the day's limit together.
    perform 1 from public.profiles p where p.id = target_user for update;
    select coalesce(sum(t.amount), 0) into paid_today
    from public.coin_transactions t
    where t.user_id = target_user and t.reason = 'practice_reward' and t.created_at >= today_start;
    if paid_today + reward <= daily_most then
      insert into public.coin_transactions (user_id, amount, reason, note)
      values (target_user, reward, 'practice_reward', game_slug);
      update public.profiles set coins = coins + reward where id = target_user;
    end if;
  end if;

  select count(*)::integer into total
  from public.practice_wins w
  where w.user_id = target_user and w.game = game_slug;
  return total;
end;
$$;

revoke execute on function public.record_practice_win(uuid, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- ATZAR: a prize for every roll, by its tier
-- ---------------------------------------------------------------------------
-- The tiers are the share of all possible rolls a roll beats (0023). On
-- average a roll pays about 16¤, less than the 20¤ an extra roll costs, and
-- the free roll of the day pays the same.
create table if not exists public.roll_prizes (
  tier text primary key
    check (tier in ('trash', 'common', 'uncommon', 'rare', 'epic', 'anomaly', 'mythic')),
  coins integer not null check (coins >= 0)
);

alter table public.roll_prizes enable row level security;

drop policy if exists "anyone reads the roll prizes" on public.roll_prizes;
create policy "anyone reads the roll prizes"
  on public.roll_prizes for select
  to anon, authenticated
  using (true);

insert into public.roll_prizes (tier, coins) values
  ('trash', 0),
  ('common', 5),
  ('uncommon', 10),
  ('rare', 20),
  ('epic', 40),
  ('anomaly', 80),
  ('mythic', 300)
on conflict (tier) do update set coins = excluded.coins;

-- Pays a roll's prize. Called by the site's server once for each roll it has
-- recorded, online or on the machine; only it knows a roll's tier.
create or replace function public.pay_roll_prize(target_user uuid, roll_tier text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  prize integer;
begin
  select coins into prize from public.roll_prizes where tier = roll_tier;
  if prize is null then
    raise exception 'unknown_tier';
  end if;
  if prize = 0 then
    return 0;
  end if;

  insert into public.coin_transactions (user_id, amount, reason, note)
  values (target_user, prize, 'roll_prize', roll_tier);
  update public.profiles set coins = coins + prize where id = target_user;
  return prize;
end;
$$;

revoke execute on function public.pay_roll_prize(uuid, text) from public, anon, authenticated;
