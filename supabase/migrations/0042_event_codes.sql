-- Admin event codes: a reward citizens redeem once, before it expires
-- (the gifts tab). Also lets admins gift ATZAR rolls, to one citizen or in
-- bulk, the same way they already gift coins and crates.
--
-- Safe to run again.

-- ---------------------------------------------------------------------------
-- event_codes — a reward waiting behind a code, until it expires
-- ---------------------------------------------------------------------------
create table if not exists public.event_codes (
  code text primary key,
  reward_coins integer not null default 0,
  reward_crates integer not null default 0,
  reward_rolls integer not null default 0,
  expires_at timestamptz not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.event_codes enable row level security;

drop policy if exists "admins read every event code" on public.event_codes;
create policy "admins read every event code"
  on public.event_codes for select
  to authenticated
  using (exists (select 1 from public.profiles where id = auth.uid() and is_admin));

-- No insert/update/delete policies: changed only through admin_create_event_code().

-- ---------------------------------------------------------------------------
-- event_code_redemptions — once per citizen per code
-- ---------------------------------------------------------------------------
create table if not exists public.event_code_redemptions (
  id uuid primary key default gen_random_uuid(),
  code text not null references public.event_codes (code) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  redeemed_at timestamptz not null default now(),
  unique (code, user_id)
);

alter table public.event_code_redemptions enable row level security;

drop policy if exists "citizens read their own redemptions" on public.event_code_redemptions;
create policy "citizens read their own redemptions"
  on public.event_code_redemptions for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "admins read every redemption" on public.event_code_redemptions;
create policy "admins read every redemption"
  on public.event_code_redemptions for select
  to authenticated
  using (exists (select 1 from public.profiles where id = auth.uid() and is_admin));

-- No insert/update/delete policies: changed only through redeem_event_code().

-- ---------------------------------------------------------------------------
-- admin_create_event_code — a reward waiting behind a code
-- ---------------------------------------------------------------------------
create or replace function public.admin_create_event_code(
  code text,
  reward_coins integer default 0,
  reward_crates integer default 0,
  reward_rolls integer default 0,
  expires_at timestamptz default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  normalized text := upper(trim(code));
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'Only the Commissariat may create event codes.';
  end if;
  if normalized = '' or length(normalized) > 40 then
    raise exception 'invalid_code';
  end if;
  if reward_coins is null or reward_coins < 0 or reward_coins > 10000 then
    raise exception 'invalid_coins';
  end if;
  if reward_crates is null or reward_crates < 0 or reward_crates > 10 then
    raise exception 'invalid_crates';
  end if;
  if reward_rolls is null or reward_rolls < 0 or reward_rolls > 100 then
    raise exception 'invalid_rolls';
  end if;
  if reward_coins = 0 and reward_crates = 0 and reward_rolls = 0 then
    raise exception 'empty_gift';
  end if;
  if expires_at is null or expires_at <= now() then
    raise exception 'invalid_expiry';
  end if;

  insert into public.event_codes (code, reward_coins, reward_crates, reward_rolls, expires_at, created_by)
  values (normalized, reward_coins, reward_crates, reward_rolls, expires_at, auth.uid());
exception
  when unique_violation then
    raise exception 'code_taken';
end;
$$;

revoke execute on function public.admin_create_event_code(text, integer, integer, integer, timestamptz) from public, anon;
grant execute on function public.admin_create_event_code(text, integer, integer, integer, timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- redeem_event_code — once per citizen, before it expires
-- ---------------------------------------------------------------------------
create or replace function public.redeem_event_code(code text)
returns table (reward_coins integer, reward_crates integer, reward_rolls integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  normalized text := upper(trim(code));
  found public.event_codes;
begin
  if auth.uid() is null then
    raise exception 'Only citizens may redeem a code, comrade.';
  end if;

  select * into found from public.event_codes where event_codes.code = normalized;
  if found is null then
    raise exception 'unknown_code';
  end if;
  if found.expires_at <= now() then
    raise exception 'expired_code';
  end if;

  begin
    insert into public.event_code_redemptions (code, user_id) values (normalized, auth.uid());
  exception
    when unique_violation then
      raise exception 'already_redeemed';
  end;

  if found.reward_coins > 0 then
    insert into public.coin_transactions (user_id, amount, reason, note)
    values (auth.uid(), found.reward_coins, 'event_grant', 'Event code ' || normalized);
    update public.profiles set coins = coins + found.reward_coins where id = auth.uid();
  end if;

  if found.reward_crates > 0 then
    insert into public.lootbox_gifts (recipient, sender, from_admin)
    select auth.uid(), found.created_by, true from generate_series(1, found.reward_crates);
  end if;

  if found.reward_rolls > 0 then
    update public.profiles set extra_rolls = extra_rolls + found.reward_rolls where id = auth.uid();
  end if;

  return query select found.reward_coins, found.reward_crates, found.reward_rolls;
end;
$$;

revoke execute on function public.redeem_event_code(text) from public, anon;
grant execute on function public.redeem_event_code(text) to authenticated;

-- ---------------------------------------------------------------------------
-- admin_gift_rolls — ATZAR rolls for one citizen, free of charge
-- ---------------------------------------------------------------------------
create or replace function public.admin_gift_rolls(target_user uuid, how_many integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'Only the Commissariat may hand out rolls.';
  end if;
  if how_many is null or how_many < 1 or how_many > 100 then
    raise exception 'invalid_amount';
  end if;
  if not exists (select 1 from public.profiles where id = target_user) then
    raise exception 'unknown_citizen';
  end if;

  update public.profiles set extra_rolls = extra_rolls + how_many where id = target_user;
end;
$$;

revoke execute on function public.admin_gift_rolls(uuid, integer) from public, anon;
grant execute on function public.admin_gift_rolls(uuid, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- admin_bulk_gift — now rolls too (changes its signature, so this drops the
-- version from 0027 before recreating it)
-- ---------------------------------------------------------------------------
drop function if exists public.admin_bulk_gift(text, integer, integer, integer, text[], text, boolean);

create or replace function public.admin_bulk_gift(
  audience text,
  coins integer default 0,
  crates integer default 0,
  rolls integer default 0,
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
  if rolls is null or rolls < 0 or rolls > 100 then
    raise exception 'invalid_rolls';
  end if;
  if not dry_run and coins = 0 and crates = 0 and rolls = 0 then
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

  if rolls > 0 then
    update public.profiles set extra_rolls = profiles.extra_rolls + admin_bulk_gift.rolls where id = any (recipients);
  end if;

  return cardinality(recipients);
end;
$$;

revoke execute on function public.admin_bulk_gift(text, integer, integer, integer, integer, text[], text, boolean) from public, anon;
grant execute on function public.admin_bulk_gift(text, integer, integer, integer, integer, text[], text, boolean) to authenticated;
