-- General proposals: citizens suggest anything for the site (a game, a
-- feature, a cosmetic, a change to the market…), apart from ATZAR badges,
-- which keep their own proposals (0024).
--
-- Admins review them as they review badge proposals: approve, reject, put
-- back to review, or delete. They can also mark a proposal implemented, and
-- reward its citizen with coins for it, once.
--
-- Safe to run again.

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
    'roll_champion',
    -- An implemented proposal.
    'proposal_reward'
  )
);

create table if not exists public.proposals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  category text not null check (category in ('game', 'feature', 'cosmetic', 'market', 'atzar', 'other')),
  title text not null check (char_length(btrim(title)) between 1 and 80),
  description text not null check (char_length(btrim(description)) between 1 and 2000),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected', 'implemented')),
  created_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  -- Coins paid for it once implemented; null until then.
  reward integer check (reward is null or reward > 0),
  rewarded_by uuid references public.profiles (id) on delete set null,
  rewarded_at timestamptz,
  check ((reward is null) = (rewarded_at is null))
);

create index if not exists proposals_user_idx on public.proposals (user_id);
create index if not exists proposals_status_idx on public.proposals (status, created_at);

alter table public.proposals enable row level security;

drop policy if exists "citizens read their own proposals, admins every one" on public.proposals;
create policy "citizens read their own proposals, admins every one"
  on public.proposals for select
  to authenticated
  using (
    user_id = auth.uid()
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin)
  );

-- A proposal arrives pending, unreviewed and unrewarded.
drop policy if exists "citizens make proposals" on public.proposals;
create policy "citizens make proposals"
  on public.proposals for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and status = 'pending'
    and reviewed_by is null
    and reviewed_at is null
    and reward is null
    and rewarded_by is null
    and rewarded_at is null
  );

drop policy if exists "citizens withdraw their pending proposals, admins delete any" on public.proposals;
create policy "citizens withdraw their pending proposals, admins delete any"
  on public.proposals for delete
  to authenticated
  using (
    (user_id = auth.uid() and status = 'pending')
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin)
  );

-- No update policy: changed only through the functions below.

-- No more than 5 proposals waiting at once per citizen.
create or replace function public.limit_pending_proposals()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (
    select count(*) from public.proposals
    where user_id = new.user_id and status = 'pending'
  ) >= 5 then
    raise exception 'too_many_pending';
  end if;
  return new;
end;
$$;

drop trigger if exists limit_pending_proposals on public.proposals;
create trigger limit_pending_proposals
  before insert on public.proposals
  for each row execute function public.limit_pending_proposals();

-- ---------------------------------------------------------------------------
-- review_proposal — an admin approves, rejects, reopens or marks implemented
-- ---------------------------------------------------------------------------
-- A rewarded proposal stays implemented: its coins have been paid.
create or replace function public.review_proposal(proposal_id uuid, verdict text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  target record;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'Only the Commissariat may review proposals.';
  end if;
  if verdict is null or verdict not in ('pending', 'accepted', 'rejected', 'implemented') then
    raise exception 'invalid_verdict';
  end if;

  select * into target from public.proposals where id = proposal_id for update;
  if not found then
    raise exception 'unknown_proposal';
  end if;
  if target.reward is not null and verdict <> 'implemented' then
    raise exception 'already_rewarded';
  end if;

  update public.proposals
  set status = verdict,
      reviewed_by = case when verdict = 'pending' then null else auth.uid() end,
      reviewed_at = case when verdict = 'pending' then null else now() end
  where id = proposal_id;
end;
$$;

revoke execute on function public.review_proposal(uuid, text) from public, anon;
grant execute on function public.review_proposal(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- reward_proposal — an admin pays a citizen for a proposal now implemented
-- ---------------------------------------------------------------------------
-- Marks it implemented and pays the coins, once. An admin cannot reward a
-- proposal of their own.
create or replace function public.reward_proposal(proposal_id uuid, coins integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  target record;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'Only the Commissariat may reward proposals.';
  end if;
  if coins is null or coins < 1 or coins > 10000 then
    raise exception 'invalid_reward';
  end if;

  select * into target from public.proposals where id = proposal_id for update;
  if not found then
    raise exception 'unknown_proposal';
  end if;
  if target.reward is not null then
    raise exception 'already_rewarded';
  end if;
  if target.user_id = auth.uid() then
    raise exception 'own_proposal';
  end if;

  update public.proposals
  set status = 'implemented',
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      reward = coins,
      rewarded_by = auth.uid(),
      rewarded_at = now()
  where id = proposal_id;

  insert into public.coin_transactions (user_id, amount, reason, note, created_by)
  values (target.user_id, coins, 'proposal_reward', left(target.title, 80), auth.uid());
  update public.profiles set coins = profiles.coins + reward_proposal.coins where id = target.user_id;
end;
$$;

revoke execute on function public.reward_proposal(uuid, integer) from public, anon;
grant execute on function public.reward_proposal(uuid, integer) to authenticated;
