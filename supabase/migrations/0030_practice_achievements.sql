-- Achievements for practice mode: a first practice win in each game, 10 and
-- 50 of them, and a couple of feats only practice allows (the extra
-- operations in the Five-Year Plan, words of any length in Newspeak).
--
-- The site's server records each practice win and awards the achievements;
-- only it can tell a win from a replay of the moves.

insert into public.stickers (id, price) values
  ('practice-quota-won', null),
  ('practice-quota-10', null),
  ('practice-quota-50', null),
  ('practice-quota-extra', null),
  ('practice-interrogation-won', null),
  ('practice-interrogation-10', null),
  ('practice-interrogation-50', null),
  ('practice-newspeak-won', null),
  ('practice-newspeak-10', null),
  ('practice-newspeak-50', null),
  ('practice-newspeak-long', null)
on conflict (id) do update set price = excluded.price;

-- Each practice puzzle a citizen has solved, once.
create table if not exists public.practice_wins (
  user_id uuid not null references public.profiles (id) on delete cascade,
  game text not null check (game in ('newspeak', 'interrogation', 'quota')),
  puzzle text not null check (char_length(puzzle) between 1 and 100),
  won_at timestamptz not null default now(),
  primary key (user_id, game, puzzle)
);

alter table public.practice_wins enable row level security;

drop policy if exists "citizens see their own practice wins" on public.practice_wins;
create policy "citizens see their own practice wins"
  on public.practice_wins for select
  to authenticated
  using (user_id = auth.uid());

-- No write policies: written only by record_practice_win().

-- Records a solved practice puzzle and returns how many different ones the
-- citizen has solved in that game. Solving the same puzzle again changes
-- nothing. Called only by the site's server.
create or replace function public.record_practice_win(target_user uuid, game_slug text, puzzle_id text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  total integer;
begin
  insert into public.practice_wins (user_id, game, puzzle)
  values (target_user, game_slug, puzzle_id)
  on conflict do nothing;

  select count(*)::integer into total
  from public.practice_wins w
  where w.user_id = target_user and w.game = game_slug;
  return total;
end;
$$;

revoke execute on function public.record_practice_win(uuid, text, text) from public, anon, authenticated;
