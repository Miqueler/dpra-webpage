-- The admin console: feature switches, bulk gifts and the statistics
-- dashboard (guide/PROP.md, section 6).

-- ---------------------------------------------------------------------------
-- feature_switches — parts of the site the Commissariat can close
-- ---------------------------------------------------------------------------
-- One row per feature. A feature with no row, or with enabled = true, is open.
-- The online ATZAR machine and email login keep their own switches
-- (atzar_settings, auth_settings), which predate this table.
create table if not exists public.feature_switches (
  feature text primary key check (
    feature in ('newspeak', 'interrogation', 'quota', 'shop', 'lootboxes', 'gifting', 'daily_bonus')
  ),
  enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);

insert into public.feature_switches (feature)
values ('newspeak'), ('interrogation'), ('quota'), ('shop'), ('lootboxes'), ('gifting'), ('daily_bonus')
on conflict (feature) do nothing;

alter table public.feature_switches enable row level security;

-- Visitors too: the games can be practised logged out.
drop policy if exists "anyone sees which features are open" on public.feature_switches;
create policy "anyone sees which features are open"
  on public.feature_switches for select
  to anon, authenticated
  using (true);

-- No insert/update/delete policies: changed only through set_feature().

create or replace function public.feature_enabled(feature_name text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select enabled from public.feature_switches where feature = feature_name), true);
$$;

revoke execute on function public.feature_enabled(text) from public;
grant execute on function public.feature_enabled(text) to anon, authenticated;

create or replace function public.set_feature(feature_name text, enabled boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'Only the Commissariat may open and close the Republic''s services.';
  end if;
  if enabled is null then
    raise exception 'A service is either open or closed.';
  end if;

  update public.feature_switches
  set enabled = set_feature.enabled, updated_at = now(), updated_by = auth.uid()
  where feature = feature_name;
  if not found then
    raise exception 'unknown_feature';
  end if;
end;
$$;

revoke execute on function public.set_feature(text, boolean) from public, anon;
grant execute on function public.set_feature(text, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Closing the shop, the crates, gifting and the daily bonus
-- ---------------------------------------------------------------------------
-- Each of them writes to the ledger with its own reason, so one trigger closes
-- them all, whichever function they go through. Raising here rolls back the
-- whole call: no coins move and nothing is drawn. Admin gifts and grants have
-- other reasons and are never closed.
create or replace function public.refuse_closed_features()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  closed_feature text;
begin
  closed_feature := case new.reason
    when 'sticker_purchase' then 'shop'
    when 'lootbox_purchase' then 'lootboxes'
    when 'lootbox_gift' then 'gifting'
    when 'daily_bonus' then 'daily_bonus'
  end;
  if closed_feature is not null and not public.feature_enabled(closed_feature) then
    raise exception 'feature_disabled';
  end if;
  return new;
end;
$$;

drop trigger if exists coin_transactions_refuse_closed on public.coin_transactions;
create trigger coin_transactions_refuse_closed
  before insert on public.coin_transactions
  for each row execute function public.refuse_closed_features();

-- Opening a gifted crate moves no coins, so it is closed on its own table.
create or replace function public.refuse_closed_gift_opening()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.opened_at is null and new.opened_at is not null and not public.feature_enabled('lootboxes') then
    raise exception 'feature_disabled';
  end if;
  return new;
end;
$$;

drop trigger if exists lootbox_gifts_refuse_closed on public.lootbox_gifts;
create trigger lootbox_gifts_refuse_closed
  before update on public.lootbox_gifts
  for each row execute function public.refuse_closed_gift_opening();

-- ---------------------------------------------------------------------------
-- admin_bulk_gift — coins and crates for many citizens at once
-- ---------------------------------------------------------------------------
-- The audience is one of:
--   'everyone'  every citizen
--   'active'    citizens who did something (a game, a roll, the daily bonus)
--               in the last active_days days
--   'list'      the citizens named in usernames (unknown names are ignored)
-- With dry_run, nothing is given: the answer is how many citizens would get
-- it, so the admin can check before confirming. Coins are recorded in the
-- ledger as an event grant, with the note.
create or replace function public.admin_bulk_gift(
  audience text,
  coins integer default 0,
  crates integer default 0,
  active_days integer default 7,
  usernames text[] default null,
  gift_note text default null,
  dry_run boolean default false
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  today date := (now() at time zone 'Europe/Madrid')::date;
  recipients uuid[];
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'Only the Commissariat may hand out gifts.';
  end if;
  if coins is null or coins < 0 or coins > 10000 then
    raise exception 'invalid_coins';
  end if;
  if crates is null or crates < 0 or crates > 10 then
    raise exception 'invalid_crates';
  end if;
  if not dry_run and coins = 0 and crates = 0 then
    raise exception 'empty_gift';
  end if;

  if audience = 'everyone' then
    select array_agg(id) into recipients from public.profiles;
  elsif audience = 'active' then
    if active_days is null or active_days < 1 or active_days > 365 then
      raise exception 'invalid_days';
    end if;
    select array_agg(distinct user_id) into recipients
    from public.activity_days
    where day > today - active_days;
  elsif audience = 'list' then
    select array_agg(id) into recipients
    from public.profiles
    where lower(username) in (select lower(trim(u)) from unnest(coalesce(usernames, '{}')) u);
  else
    raise exception 'invalid_audience';
  end if;

  recipients := coalesce(recipients, '{}');
  if dry_run or cardinality(recipients) = 0 then
    return cardinality(recipients);
  end if;

  if coins > 0 then
    insert into public.coin_transactions (user_id, amount, reason, note, created_by)
    select r, coins, 'event_grant', nullif(trim(gift_note), ''), auth.uid()
    from unnest(recipients) r;
    update public.profiles set coins = profiles.coins + admin_bulk_gift.coins where id = any (recipients);
  end if;

  if crates > 0 then
    insert into public.lootbox_gifts (recipient, sender, from_admin)
    select r, auth.uid(), true
    from unnest(recipients) r, generate_series(1, crates);
  end if;

  return cardinality(recipients);
end;
$$;

revoke execute on function public.admin_bulk_gift(text, integer, integer, integer, text[], text, boolean) from public, anon;
grant execute on function public.admin_bulk_gift(text, integer, integer, integer, text[], text, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- admin_statistics — the numbers behind the dashboard
-- ---------------------------------------------------------------------------
-- Everything in one call, as JSON, over the last window_days days (in
-- Barcelona). Daily series have one entry per day, zeros included.
create or replace function public.admin_statistics(window_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  today date := (now() at time zone 'Europe/Madrid')::date;
  first_day date;
  result jsonb;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'Only the Commissariat may read the statistics.';
  end if;
  if window_days is null or window_days < 1 or window_days > 366 then
    raise exception 'invalid_days';
  end if;
  first_day := today - (window_days - 1);

  with days as (
    select d::date as day from generate_series(first_day, today, interval '1 day') d
  ),
  ledger as (
    select (created_at at time zone 'Europe/Madrid')::date as day, amount, reason
    from public.coin_transactions
    where created_at >= (first_day::timestamp at time zone 'Europe/Madrid')
  )
  select jsonb_build_object(
    'window_days', window_days,
    'totals', jsonb_build_object(
      'citizens', (select count(*) from public.profiles),
      'admins', (select count(*) from public.profiles where is_admin),
      'new_citizens', (select count(*) from public.profiles
                       where (created_at at time zone 'Europe/Madrid')::date >= first_day),
      'coins', (select coalesce(sum(coins), 0) from public.profiles),
      'active_today', (select count(*) from public.activity_days where day = today),
      'active_week', (select count(distinct user_id) from public.activity_days where day > today - 7),
      'active_window', (select count(distinct user_id) from public.activity_days where day >= first_day),
      'games', (select count(*) from public.game_sessions where day >= first_day and status <> 'playing'),
      'rolls', (select count(*) from public.rng_sessions
                where (played_at at time zone 'Europe/Madrid')::date >= first_day),
      'crates_opened', (select count(*) from ledger where reason = 'lootbox_purchase')
                     + (select count(*) from public.lootbox_gifts
                        where (opened_at at time zone 'Europe/Madrid')::date >= first_day),
      'crates_waiting', (select count(*) from public.lootbox_gifts where opened_at is null),
      'gifts_sent', (select count(*) from public.lootbox_gifts
                     where not from_admin
                       and (created_at at time zone 'Europe/Madrid')::date >= first_day),
      'stickers_stuck', (select coalesce(sum(sticker_count), 0) from public.sticker_spots
                         where (created_at at time zone 'Europe/Madrid')::date >= first_day),
      'proposals_pending', (select count(*) from public.badge_proposals where status = 'pending')
    ),
    'daily', (
      select jsonb_agg(jsonb_build_object(
        'day', d.day,
        'active', (select count(*) from public.activity_days a where a.day = d.day),
        'new_citizens', (select count(*) from public.profiles p
                         where (p.created_at at time zone 'Europe/Madrid')::date = d.day),
        'games', (select count(*) from public.game_sessions g where g.day = d.day and g.status <> 'playing'),
        'rolls', (select count(*) from public.rng_sessions r
                  where (r.played_at at time zone 'Europe/Madrid')::date = d.day),
        'coins_in', (select coalesce(sum(amount), 0) from ledger l where l.day = d.day and l.amount > 0),
        'coins_out', (select coalesce(-sum(amount), 0) from ledger l where l.day = d.day and l.amount < 0)
      ) order by d.day)
      from days d
    ),
    'coins_by_reason', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'reason', reason,
        'created', created,
        'destroyed', destroyed,
        'movements', movements
      ) order by created + destroyed desc), '[]')
      from (
        select reason,
          coalesce(sum(amount) filter (where amount > 0), 0) as created,
          coalesce(-sum(amount) filter (where amount < 0), 0) as destroyed,
          count(*) as movements
        from ledger
        group by reason
      ) r
    ),
    'games_by_kind', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'game', game, 'won', won, 'lost', lost, 'playing', playing, 'players', players
      ) order by game), '[]')
      from (
        select game,
          count(*) filter (where status = 'won') as won,
          count(*) filter (where status = 'lost') as lost,
          count(*) filter (where status = 'playing') as playing,
          count(distinct user_id) as players
        from public.game_sessions
        where day >= first_day
        group by game
      ) g
    ),
    'hats_by_rarity', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'rarity', hr.rarity,
        'kinds', (select count(*) from public.hats h where h.rarity = hr.rarity),
        'owners', (select count(distinct ch.user_id) from public.citizen_hats ch
                   join public.hats h on h.id = ch.hat where h.rarity = hr.rarity),
        'copies', (select coalesce(sum(ch.copies), 0) from public.citizen_hats ch
                   join public.hats h on h.id = ch.hat where h.rarity = hr.rarity)
      ) order by hr.weight desc), '[]')
      from public.hat_rarities hr
    ),
    'most_active', (
      select coalesce(jsonb_agg(jsonb_build_object('username', p.username, 'days', a.days)
                     order by a.days desc, p.username), '[]')
      from (
        select user_id, count(*) as days
        from public.activity_days
        where day >= first_day
        group by user_id
        order by count(*) desc
        limit 5
      ) a
      join public.profiles p on p.id = a.user_id
    ),
    'richest', (
      select coalesce(jsonb_agg(jsonb_build_object('username', username, 'coins', coins)
                     order by coins desc, username), '[]')
      from (select username, coins from public.profiles order by coins desc, username limit 5) p
    )
  ) into result;

  return result;
end;
$$;

revoke execute on function public.admin_statistics(integer) from public, anon;
grant execute on function public.admin_statistics(integer) to authenticated;
