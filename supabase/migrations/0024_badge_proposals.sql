-- Badge proposals: citizens suggest new ATZAR badges, with a title and a
-- description, and admins review them. An accepted proposal is not a badge
-- yet: an admin adds it by hand to src/lib/atzar/badges.ts in an update of
-- the code (guide/08-online-machine-and-badges.md).

create table if not exists public.badge_proposals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 60),
  description text not null check (char_length(btrim(description)) between 1 and 500),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
  created_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz
);

create index if not exists badge_proposals_user_idx on public.badge_proposals (user_id);
create index if not exists badge_proposals_status_idx on public.badge_proposals (status, created_at);

alter table public.badge_proposals enable row level security;

create policy "citizens read their own proposals, admins every one"
  on public.badge_proposals for select
  to authenticated
  using (
    user_id = auth.uid()
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin)
  );

-- A proposal arrives pending and unreviewed; only review_badge_proposal()
-- changes that.
create policy "citizens propose badges"
  on public.badge_proposals for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and status = 'pending'
    and reviewed_by is null
    and reviewed_at is null
  );

create policy "citizens withdraw their pending proposals, admins delete any"
  on public.badge_proposals for delete
  to authenticated
  using (
    (user_id = auth.uid() and status = 'pending')
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin)
  );

-- No update policy: reviewed only through review_badge_proposal().

-- ---------------------------------------------------------------------------
-- No more than a few proposals waiting at once per citizen
-- ---------------------------------------------------------------------------
create or replace function public.limit_pending_badge_proposals()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (
    select count(*) from public.badge_proposals
    where user_id = new.user_id and status = 'pending'
  ) >= 5 then
    raise exception 'too_many_pending';
  end if;
  return new;
end;
$$;

drop trigger if exists limit_pending_badge_proposals on public.badge_proposals;
create trigger limit_pending_badge_proposals
  before insert on public.badge_proposals
  for each row execute function public.limit_pending_badge_proposals();

-- ---------------------------------------------------------------------------
-- review_badge_proposal — an admin accepts or rejects a proposal
-- ---------------------------------------------------------------------------
create or replace function public.review_badge_proposal(proposal_id uuid, verdict text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'Only the Commissariat may review badge proposals.';
  end if;

  if verdict is null or verdict not in ('pending', 'accepted', 'rejected') then
    raise exception 'A proposal is pending, accepted or rejected.';
  end if;

  update public.badge_proposals
  set status = verdict,
      reviewed_by = case when verdict = 'pending' then null else auth.uid() end,
      reviewed_at = case when verdict = 'pending' then null else now() end
  where id = proposal_id;

  if not found then
    raise exception 'Unknown proposal.';
  end if;
end;
$$;

revoke execute on function public.review_badge_proposal(uuid, text) from public, anon;
grant execute on function public.review_badge_proposal(uuid, text) to authenticated;
