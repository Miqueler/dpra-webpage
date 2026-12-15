-- Prizes for the best ATZAR roll of each day and each week.
--
-- When a day ends (Barcelona's, as on the /atzar ranking), the citizen with
-- that day's best roll wins 100¤; when a week ends (Monday to Sunday), the
-- week's best roll wins 500¤. A tie goes to whoever rolled it first. Each
-- period is paid once, by settle_roll_champions(): Supabase Cron runs it
-- every hour, and the /atzar page runs it too, so prizes are paid even
-- without Cron.
--
-- Also: duplicate hats pay what they paid before 0033 again, in case 0033
-- ran when it still raised them.

update public.hat_rarities set dupe_coins = 25 where rarity = 'common';
update public.hat_rarities set dupe_coins = 50 where rarity = 'rare';
update public.hat_rarities set dupe_coins = 100 where rarity = 'epic';
update public.hat_rarities set dupe_coins = 250 where rarity = 'legendary';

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
    'practice_reward',
    'roll_prize',
    -- The best roll of a day or a week.
    'roll_champion'
  )
);

-- ---------------------------------------------------------------------------
-- roll_champions — who won each day and each week
-- ---------------------------------------------------------------------------
create table if not exists public.roll_champions (
  period text not null check (period in ('day', 'week')),
  -- The day, or the Monday the week starts on, in Barcelona.
  period_start date not null,
  -- Null when nobody rolled that day or week.
  user_id uuid references public.profiles (id) on delete set null,
  score integer,
  roll bigint,
  prize integer not null default 0 check (prize >= 0),
  settled_at timestamptz not null default now(),
  primary key (period, period_start)
);

alter table public.roll_champions enable row level security;

-- Champions are public to citizens, like the ranking itself.
drop policy if exists "citizens see the champions" on public.roll_champions;
create policy "citizens see the champions"
  on public.roll_champions for select
  to authenticated
  using (true);

-- No write policies: written only by settle_roll_champions().

-- ---------------------------------------------------------------------------
-- settle_roll_champions — pay every day and week that has ended
-- ---------------------------------------------------------------------------
-- Settles the days and weeks that ended since the last one settled, up to a
-- week of days and four weeks back. The first time, only yesterday and last
-- week are settled: earlier ones are not paid. Each period is paid once even
-- if this runs twice at the same time. Returns how many periods it settled.
create or replace function public.settle_roll_champions()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  day_prize constant integer := 100;
  week_prize constant integer := 500;
  today date := (now() at time zone 'Europe/Madrid')::date;
  this_week date := date_trunc('week', (now() at time zone 'Europe/Madrid'))::date;
  last_day date;
  last_week date;
  settled integer := 0;
  kind text;
  start_day date;
  span interval;
  prize integer;
  best record;
begin
  select max(period_start) into last_day from public.roll_champions where period = 'day';
  select max(period_start) into last_week from public.roll_champions where period = 'week';

  for kind, start_day in
    select 'day', d::date
    from generate_series(
      greatest(coalesce(last_day + 1, today - 1), today - 7),
      today - 1,
      interval '1 day'
    ) d
    union all
    select 'week', w::date
    from generate_series(
      greatest(coalesce(last_week + 7, this_week - 7), this_week - 28),
      this_week - 7,
      interval '7 days'
    ) w
    order by 1, 2
  loop
    span := case when kind = 'day' then interval '1 day' else interval '7 days' end;
    prize := case when kind = 'day' then day_prize else week_prize end;

    select r.user_id, r.score,
      case
        when jsonb_typeof(r.payload -> 'number') = 'number'
          then (r.payload ->> 'number')::numeric::bigint
      end as roll
    into best
    from public.rng_sessions r
    where r.score is not null
      and r.user_id is not null
      and r.played_at >= start_day::timestamp at time zone 'Europe/Madrid'
      and r.played_at < (start_day::timestamp + span) at time zone 'Europe/Madrid'
    order by r.score desc, r.played_at asc
    limit 1;

    insert into public.roll_champions (period, period_start, user_id, score, roll, prize)
    values (kind, start_day, best.user_id, best.score, best.roll, case when best.user_id is null then 0 else prize end)
    on conflict do nothing;

    -- Paid only by whoever recorded the period first.
    if found then
      settled := settled + 1;
      if best.user_id is not null then
        insert into public.coin_transactions (user_id, amount, reason, note)
        values (best.user_id, prize, 'roll_champion', kind || ' ' || start_day);
        update public.profiles set coins = coins + prize where id = best.user_id;
      end if;
    end if;
  end loop;

  return settled;
end;
$$;

revoke execute on function public.settle_roll_champions() from public, anon;
grant execute on function public.settle_roll_champions() to authenticated;

-- ---------------------------------------------------------------------------
-- Supabase Cron: every hour, a few minutes past
-- ---------------------------------------------------------------------------
do $cron$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    -- Scheduling a job under an existing name replaces it.
    perform cron.schedule('roll-champions', '5 * * * *', 'select public.settle_roll_champions()');
  end if;
exception when others then
  raise notice 'The roll prizes could not be scheduled with pg_cron (%). They will be paid when /atzar is opened.', sqlerrm;
end
$cron$;
