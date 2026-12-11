-- DPRA coins for daily activity.
--
-- A citizen is active on a day (in Barcelona) when they claim the daily
-- ration, play a daily game or roll on ATZAR. Days in a row make a streak,
-- and reaching each of the streak milestones below pays coins. Finishing a
-- daily game pays coins too, once per game per day.
--
-- All of it is written here, by triggers and security-definer functions:
-- the site's code does not move coins itself.

-- ---------------------------------------------------------------------------
-- New reasons in the ledger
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
    'streak_bonus'
  )
);

-- A daily game pays once: the note names the game and the day.
create unique index if not exists coin_transactions_game_reward_idx
  on public.coin_transactions (user_id, note)
  where reason = 'game_reward';

-- ---------------------------------------------------------------------------
-- activity_days — the days each citizen did something
-- ---------------------------------------------------------------------------
create table if not exists public.activity_days (
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- The day in Barcelona, as for the daily games.
  day date not null,
  primary key (user_id, day)
);

alter table public.activity_days enable row level security;

create policy "citizens read their own activity"
  on public.activity_days for select
  to authenticated
  using (user_id = auth.uid());

-- No insert/update/delete policies: written only by record_activity().

-- ---------------------------------------------------------------------------
-- streak_milestones — what a streak pays on reaching so many days
-- ---------------------------------------------------------------------------
create table if not exists public.streak_milestones (
  days integer primary key check (days > 1),
  coins integer not null check (coins > 0)
);

alter table public.streak_milestones enable row level security;

create policy "anyone reads the milestones"
  on public.streak_milestones for select
  to anon, authenticated
  using (true);

insert into public.streak_milestones (days, coins) values
  (3, 20),
  (7, 50),
  (14, 100),
  (30, 250),
  (60, 500),
  (100, 1000),
  (180, 1500),
  (365, 3000)
on conflict (days) do update set coins = excluded.coins;

-- ---------------------------------------------------------------------------
-- record_activity — marks today as active and pays a milestone reached
-- ---------------------------------------------------------------------------
-- Returns the coins paid for a milestone (0 if none, or if the citizen was
-- already active today).
create or replace function public.record_activity(target_user uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  today date := (now() at time zone 'Europe/Madrid')::date;
  streak integer;
  reward integer;
begin
  insert into public.activity_days (user_id, day)
  values (target_user, today)
  on conflict (user_id, day) do nothing;
  -- Already active today: the streak did not grow.
  if not found then
    return 0;
  end if;

  -- Days in a row ending today: the n-th most recent day is n days ago
  -- for as long as there is no gap.
  select count(*) into streak
  from (
    select today - a.day as gap, row_number() over (order by a.day desc) - 1 as rn
    from public.activity_days a
    where a.user_id = target_user and a.day <= today
  ) days
  where gap = rn;

  select coins into reward from public.streak_milestones where days = streak;
  if reward is null then
    return 0;
  end if;

  insert into public.coin_transactions (user_id, amount, reason, note)
  values (target_user, reward, 'streak_bonus', streak || ' days');
  update public.profiles set coins = coins + reward where id = target_user;
  return reward;
end;
$$;

revoke execute on function public.record_activity(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- The daily ration counts as activity
-- ---------------------------------------------------------------------------
create or replace function public.claim_daily_bonus()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  already_claimed date;
  bonus_amount integer := 10;
begin
  select last_daily_bonus_at into already_claimed
  from public.profiles where id = auth.uid();

  if already_claimed = current_date then
    raise exception 'The daily bonus has already been distributed today, citizen.';
  end if;

  insert into public.coin_transactions (user_id, amount, reason)
  values (auth.uid(), bonus_amount, 'daily_bonus');

  update public.profiles
  set coins = coins + bonus_amount, last_daily_bonus_at = current_date
  where id = auth.uid();

  perform public.record_activity(auth.uid());
  return bonus_amount;
end;
$$;

-- ---------------------------------------------------------------------------
-- Daily games: playing counts as activity, finishing pays
-- ---------------------------------------------------------------------------
-- Pays for a finished daily game, once per game per day: Newspeak played in
-- several languages pays for the first one finished.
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
  reward integer := case when won then 15 else 5 end;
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

create or replace function public.game_session_activity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    perform public.record_activity(new.user_id);
  end if;
  if new.status <> 'playing' and (tg_op = 'INSERT' or old.status = 'playing') then
    perform public.reward_daily_game(new.user_id, new.game, new.day, new.status = 'won');
  end if;
  return new;
end;
$$;

drop trigger if exists game_session_activity on public.game_sessions;
create trigger game_session_activity
  after insert or update of status on public.game_sessions
  for each row execute function public.game_session_activity();

-- ---------------------------------------------------------------------------
-- ATZAR rolls count as activity, on the machine or online
-- ---------------------------------------------------------------------------
create or replace function public.roll_activity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.record_activity(new.user_id);
  return new;
end;
$$;

drop trigger if exists roll_activity on public.rng_sessions;
create trigger roll_activity
  after insert on public.rng_sessions
  for each row execute function public.roll_activity();
