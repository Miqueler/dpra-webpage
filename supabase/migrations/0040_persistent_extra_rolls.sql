-- Purchased ATZAR rolls now live on the citizen's profile, not a specific
-- day's row.
--
-- Before this, extra_rolls was stored per (user_id, roll_date). Every reader
-- (the dashboard, the play page, the physical machine's status/submit
-- routes, record_online_play) only ever looked at *today's* row, so a roll
-- bought today and not spent by midnight was never lost exactly, but it was
-- stranded: tomorrow's row starts fresh at 0, and nothing ever looks at
-- yesterday's row again. The free roll is rightly a daily thing; a roll
-- someone paid coins for should not expire.
--
-- Safe to run again.

-- ---------------------------------------------------------------------------
-- profiles.extra_rolls — a standing balance of purchased rolls
-- ---------------------------------------------------------------------------
alter table public.profiles add column if not exists extra_rolls integer not null default 0;

-- Recovers whatever is stranded in old daily_rolls rows into the new
-- balance, so nobody loses what they already paid for. Harmless to run
-- again: by the time it would run a second time, daily_rolls.extra_rolls is
-- already gone (dropped below).
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'daily_rolls' and column_name = 'extra_rolls'
  ) then
    update public.profiles p
    set extra_rolls = p.extra_rolls + coalesce(
      (select sum(d.extra_rolls) from public.daily_rolls d where d.user_id = p.id),
      0
    );
  end if;
end;
$$;

alter table public.daily_rolls drop column if exists extra_rolls;

-- profiles already lets its owner update their own row (display fields only;
-- protect_profile_columns, redefined by 0002 to check current_user, enforces
-- the column restriction with a trigger since RLS itself is row- not
-- column-level). extra_rolls must join that blocklist, or a citizen could
-- buy themself rolls for free with a plain update.
create or replace function public.protect_profile_columns()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if new.coins is distinct from old.coins
    or new.rank is distinct from old.rank
    or new.is_admin is distinct from old.is_admin
    or new.machine_code is distinct from old.machine_code
    or new.invited_by is distinct from old.invited_by
    or new.last_daily_bonus_at is distinct from old.last_daily_bonus_at
    or new.extra_rolls is distinct from old.extra_rolls
  then
    raise exception 'Only the Party may alter that field, citizen.';
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- buy_rolls — now credits the standing balance, not today's row
-- ---------------------------------------------------------------------------
create or replace function public.buy_rolls(quantity integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  roll_cost constant integer := 20;
  balance integer;
begin
  if auth.uid() is null then
    raise exception 'Only citizens may buy rolls, comrade.';
  end if;
  if quantity is null or quantity not between 1 and 100 then
    raise exception 'You may buy between 1 and 100 rolls at a time, citizen.';
  end if;

  -- Locked, so two purchases sent at once cannot spend the same coins.
  select coins into balance from public.profiles where id = auth.uid() for update;
  if balance is null or balance < roll_cost * quantity then
    raise exception 'Insufficient coins, citizen.';
  end if;

  update public.profiles
  set extra_rolls = extra_rolls + quantity, coins = coins - roll_cost * quantity
  where id = auth.uid();

  insert into public.coin_transactions (user_id, amount, reason)
  values (auth.uid(), -roll_cost * quantity, 'roll_purchase');
end;
$$;

revoke execute on function public.buy_rolls(integer) from public, anon;
grant execute on function public.buy_rolls(integer) to authenticated;

-- ---------------------------------------------------------------------------
-- record_online_play — now spends the standing balance, not today's row
-- ---------------------------------------------------------------------------
create or replace function public.record_online_play(
  target_user uuid,
  play_score integer,
  play_payload jsonb
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  today_roll public.daily_rolls;
  spare_rolls integer;
  roll_kind text;
begin
  if not (select online_enabled from public.atzar_settings) then
    return 'disabled';
  end if;

  insert into public.daily_rolls (user_id, roll_date)
  values (target_user, current_date)
  on conflict (user_id, roll_date) do nothing;

  -- Locked, so two rolls sent at once cannot both spend the same free roll.
  select * into today_roll
  from public.daily_rolls
  where user_id = target_user and roll_date = current_date
  for update;

  if not today_roll.free_roll_used then
    update public.daily_rolls set free_roll_used = true where id = today_roll.id;
    roll_kind := 'free';
  else
    -- Locked, so two rolls sent at once cannot both spend the same purchased one.
    select extra_rolls into spare_rolls from public.profiles where id = target_user for update;
    if spare_rolls is null or spare_rolls < 1 then
      return 'no_rolls';
    end if;
    update public.profiles set extra_rolls = extra_rolls - 1 where id = target_user;
    roll_kind := 'paid';
  end if;

  insert into public.rng_sessions (user_id, score, payload, source)
  values (target_user, play_score, play_payload, 'online');

  return roll_kind;
end;
$$;

revoke execute on function public.record_online_play(uuid, integer, jsonb) from public, anon, authenticated;
grant execute on function public.record_online_play(uuid, integer, jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- record_online_plays — now checks the standing balance up front, too
-- ---------------------------------------------------------------------------
create or replace function public.record_online_plays(target_user uuid, plays jsonb)
returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  free_available boolean;
  spare_rolls integer;
  available integer;
  play jsonb;
  outcome text;
  outcomes text[] := '{}';
begin
  if jsonb_typeof(plays) is distinct from 'array' or jsonb_array_length(plays) = 0 then
    raise exception 'invalid_plays';
  end if;
  if not (select online_enabled from public.atzar_settings) then
    return array['disabled'];
  end if;

  insert into public.daily_rolls (user_id, roll_date)
  values (target_user, current_date)
  on conflict (user_id, roll_date) do nothing;

  -- Locked until all are recorded, so no other roll can spend these.
  select not free_roll_used into free_available
  from public.daily_rolls
  where user_id = target_user and roll_date = current_date
  for update;
  select extra_rolls into spare_rolls from public.profiles where id = target_user for update;

  available := coalesce(spare_rolls, 0) + case when free_available then 1 else 0 end;
  if available < jsonb_array_length(plays) then
    return array['no_rolls'];
  end if;

  for play in select value from jsonb_array_elements(plays) with ordinality order by ordinality
  loop
    outcome := public.record_online_play(target_user, (play ->> 'score')::integer, play -> 'payload');
    -- Undoes the ones already recorded (the machine was switched off midway).
    if outcome not in ('free', 'paid') then
      raise exception 'play_refused: %', outcome;
    end if;
    outcomes := outcomes || outcome;
  end loop;

  return outcomes;
end;
$$;

revoke execute on function public.record_online_plays(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.record_online_plays(uuid, jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- spend_purchased_roll — the physical machine's own atomic decrement
-- ---------------------------------------------------------------------------
-- The online machine spends through record_online_play, which already locks
-- the row it reads. The physical machine's /api/machine/submit route has
-- the hardware pick free vs. paid itself rather than asking the database,
-- so it needs its own atomic way to spend a purchased roll — this replaces
-- the route's old select-then-update, which could race two submits against
-- the same stale count. Returns whether one was actually spent.
create or replace function public.spend_purchased_roll(target_user uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  update public.profiles set extra_rolls = extra_rolls - 1
  where id = target_user and extra_rolls > 0
  returning true;
$$;

revoke execute on function public.spend_purchased_roll(uuid) from public, anon, authenticated;
grant execute on function public.spend_purchased_roll(uuid) to service_role;
