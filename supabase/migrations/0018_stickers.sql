-- Stickers: cosmetics a citizen collects in their album.
--
-- Some are earned by playing: the site's server awards those for a daily
-- game's moves through award_stickers(), and the database awards the ones
-- for streaks, a first ATZAR roll and Newspeak in every language. The rest
-- are bought in the games shop with DPRA coins through buy_sticker().
-- How each sticker looks is kept in src/lib/cosmetics/catalog.ts.

-- ---------------------------------------------------------------------------
-- stickers — every sticker there is, and its price if the shop sells it
-- ---------------------------------------------------------------------------
create table if not exists public.stickers (
  id text primary key,
  -- DPRA coins; null if it can only be earned.
  price integer check (price is null or price > 0)
);

alter table public.stickers enable row level security;

create policy "anyone reads the stickers"
  on public.stickers for select
  to anon, authenticated
  using (true);

insert into public.stickers (id, price) values
  ('op-add', null),
  ('op-sub', null),
  ('op-mul', null),
  ('op-div', null),
  ('quota-met', null),
  ('quota-all-ops', null),
  ('quota-six', null),
  ('interrogation-won', null),
  ('interrogation-fast', null),
  ('interrogation-one-shot', null),
  ('newspeak-won', null),
  ('newspeak-quick', null),
  ('newspeak-polyglot', null),
  ('streak-7', null),
  ('streak-30', null),
  ('streak-100', null),
  ('streak-365', null),
  ('atzar-first', null),
  ('pi', 80),
  ('prometo', 150),
  ('vap', 90),
  ('vep', 90),
  ('r3', 80),
  ('euler', 150),
  ('infinity', 60),
  ('aleph', 100),
  ('epsilon', 70),
  ('trivial', 60),
  ('nabla', 70),
  ('integral', 70),
  ('phi', 90),
  ('sum', 60),
  ('point-nine', 100),
  ('exists-unique', 80)
on conflict (id) do update set price = excluded.price;

-- ---------------------------------------------------------------------------
-- citizen_stickers — each citizen's album
-- ---------------------------------------------------------------------------
create table if not exists public.citizen_stickers (
  user_id uuid not null references public.profiles (id) on delete cascade,
  sticker text not null references public.stickers (id),
  source text not null check (source in ('earned', 'shop')),
  acquired_at timestamptz not null default now(),
  primary key (user_id, sticker)
);

alter table public.citizen_stickers enable row level security;

create policy "citizens read their own stickers"
  on public.citizen_stickers for select
  to authenticated
  using (user_id = auth.uid());

-- No insert/update/delete policies: written only by the functions below.

-- Buying a sticker is a new reason in the ledger.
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
    'sticker_purchase'
  )
);

-- ---------------------------------------------------------------------------
-- award_stickers — the earned stickers a game's moves won
-- ---------------------------------------------------------------------------
-- Called by the site's server only. Returns the stickers that are new to
-- the citizen. Stickers the shop sells are never given away here.
create or replace function public.award_stickers(target_user uuid, sticker_ids text[])
returns setof text
language sql
security definer
set search_path = public
as $$
  insert into public.citizen_stickers (user_id, sticker, source)
  select target_user, s.id, 'earned'
  from public.stickers s
  where s.id = any (sticker_ids) and s.price is null
  on conflict (user_id, sticker) do nothing
  returning sticker;
$$;

revoke execute on function public.award_stickers(uuid, text[]) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- buy_sticker — a citizen buys a sticker from the shop
-- ---------------------------------------------------------------------------
create or replace function public.buy_sticker(sticker_id text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  cost integer;
  balance integer;
begin
  if auth.uid() is null then
    raise exception 'Only citizens may shop, comrade.';
  end if;

  select price into cost from public.stickers where id = sticker_id;
  if cost is null then
    raise exception 'not_for_sale';
  end if;

  -- Locked, so two purchases sent at once cannot spend the same coins.
  select coins into balance from public.profiles where id = auth.uid() for update;
  if exists (
    select 1 from public.citizen_stickers where user_id = auth.uid() and sticker = sticker_id
  ) then
    raise exception 'already_owned';
  end if;
  if balance < cost then
    raise exception 'insufficient_coins';
  end if;

  insert into public.citizen_stickers (user_id, sticker, source)
  values (auth.uid(), sticker_id, 'shop');
  insert into public.coin_transactions (user_id, amount, reason, note)
  values (auth.uid(), -cost, 'sticker_purchase', sticker_id);
  update public.profiles set coins = coins - cost where id = auth.uid();
  return cost;
end;
$$;

revoke execute on function public.buy_sticker(text) from public, anon;
grant execute on function public.buy_sticker(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Streak stickers: record_activity() as in 0016, plus a sticker at 7, 30,
-- 100 and 365 days in a row.
-- ---------------------------------------------------------------------------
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

  if streak in (7, 30, 100, 365) then
    perform public.award_stickers(target_user, array['streak-' || streak]);
  end if;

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
-- A first ATZAR roll, on the machine or online
-- ---------------------------------------------------------------------------
create or replace function public.roll_activity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.record_activity(new.user_id);
  perform public.award_stickers(new.user_id, array['atzar-first']);
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Newspeak solved in all three languages on the same day
-- ---------------------------------------------------------------------------
create or replace function public.newspeak_polyglot()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.game = 'newspeak' and new.status = 'won' and (
    select count(distinct locale) from public.game_sessions
    where user_id = new.user_id and game = 'newspeak' and day = new.day and status = 'won'
  ) = 3 then
    perform public.award_stickers(new.user_id, array['newspeak-polyglot']);
  end if;
  return new;
end;
$$;

drop trigger if exists newspeak_polyglot on public.game_sessions;
create trigger newspeak_polyglot
  after insert or update of status on public.game_sessions
  for each row execute function public.newspeak_polyglot();
