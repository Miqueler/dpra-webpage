-- Rigged rolls: an admin decides what a citizen's next online ATZAR roll
-- shows, with a message from the Commissariat to go with it.
--
-- The rigged roll does not count: it spends none of the citizen's rolls, and
-- it is not recorded in rng_sessions, so it is in no ranking, wins no prize,
-- coins or achievement, and does not count as activity for the streak. Only
-- the online machine can be rigged; the physical machine rolls on its own.
--
-- Only admins see rigged rolls: the citizen finds out when they roll.

create table if not exists public.rigged_rolls (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- ATZAR rolls are 0 to 999,999 (MAX_ROLL in src/lib/atzar/badges.ts).
  roll_number integer not null check (roll_number between 0 and 999999),
  message text not null check (char_length(btrim(message)) between 1 and 280),
  set_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  -- When the citizen rolled it; null while it waits.
  used_at timestamptz
);

-- One waiting rigged roll per citizen.
create unique index if not exists rigged_rolls_waiting_idx
  on public.rigged_rolls (user_id) where used_at is null;

alter table public.rigged_rolls enable row level security;

drop policy if exists "admins see rigged rolls" on public.rigged_rolls;
create policy "admins see rigged rolls"
  on public.rigged_rolls for select
  to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin));

-- No write policies: written only by the functions below.

-- Sets a citizen's next roll, replacing one still waiting.
create or replace function public.admin_rig_roll(target_user uuid, roll_number integer, note text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'Only the Commissariat may arrange a citizen''s luck.';
  end if;
  if not exists (select 1 from public.profiles where id = target_user) then
    raise exception 'unknown_citizen';
  end if;
  if roll_number is null or roll_number < 0 or roll_number > 999999 then
    raise exception 'invalid_number';
  end if;
  if note is null or char_length(btrim(note)) not between 1 and 280 then
    raise exception 'invalid_message';
  end if;

  delete from public.rigged_rolls r where r.user_id = target_user and r.used_at is null;
  insert into public.rigged_rolls (user_id, roll_number, message, set_by)
  values (target_user, roll_number, btrim(note), auth.uid());
end;
$$;

revoke execute on function public.admin_rig_roll(uuid, integer, text) from public, anon;
grant execute on function public.admin_rig_roll(uuid, integer, text) to authenticated;

-- Calls off a citizen's waiting rigged roll, if any.
create or replace function public.admin_cancel_rigged_roll(target_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'Only the Commissariat may arrange a citizen''s luck.';
  end if;
  delete from public.rigged_rolls r where r.user_id = target_user and r.used_at is null;
end;
$$;

revoke execute on function public.admin_cancel_rigged_roll(uuid) from public, anon;
grant execute on function public.admin_cancel_rigged_roll(uuid) to authenticated;

-- Hands the site's server a citizen's waiting rigged roll and marks it used,
-- or nothing. Only once, even for two rolls sent at the same time.
create or replace function public.take_rigged_roll(target_user uuid)
returns table (roll_number integer, message text)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
begin
  return query
  update public.rigged_rolls r
  set used_at = now()
  where r.id = (
    select w.id from public.rigged_rolls w
    where w.user_id = target_user and w.used_at is null
    for update skip locked
  )
  returning r.roll_number, r.message;
end;
$$;

revoke execute on function public.take_rigged_roll(uuid) from public, anon, authenticated;
