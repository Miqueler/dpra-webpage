-- Daily games: Newspeak, The Interrogation and the Five-Year Plan.
-- Each citizen plays each game once a day. The puzzles and their answers are
-- worked out on the server (src/lib/games) and never stored: a row holds the
-- moves made, and the result. Rows are written only by the site's server,
-- with the service role, after it has checked the move; citizens can read
-- their own rows, and everyone's results through daily_game_results().

create table if not exists public.game_sessions (
  user_id uuid not null references public.profiles (id) on delete cascade,
  game text not null check (game in ('newspeak', 'interrogation', 'quota')),
  -- The day in Barcelona.
  day date not null,
  -- The language Newspeak's word is in, fixed by the first move of the day.
  locale text not null check (locale in ('ca', 'es', 'en')),
  moves jsonb not null default '[]' check (jsonb_typeof(moves) = 'array'),
  -- Kept equal to the number of moves; the server updates a row only if it
  -- still has the count it read, so two moves sent at once cannot clash.
  move_count integer not null default 0 check (move_count >= 0),
  status text not null default 'playing' check (status in ('playing', 'won', 'lost')),
  -- Newspeak and The Interrogation: moves used to win. Five-Year Plan: how far
  -- the reported figure was from the quota.
  score integer,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  primary key (user_id, game, day)
);

create index if not exists game_sessions_day_idx on public.game_sessions (game, day);

alter table public.game_sessions enable row level security;

create policy "citizens read their own games"
  on public.game_sessions for select
  to authenticated
  using (user_id = auth.uid());

-- No insert/update/delete policies: written only by the server.

-- A day's finished games, best first, without the moves: a Newspeak guess
-- would give the word away.
create or replace function public.daily_game_results(game_slug text, game_day date)
returns table (username text, status text, score integer, finished_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select p.username, g.status, g.score, g.finished_at
  from public.game_sessions g
  join public.profiles p on p.id = g.user_id
  where g.game = game_slug
    and g.day = game_day
    and g.status <> 'playing'
    and auth.uid() is not null
  order by
    -- The Five-Year Plan has a score when lost too: closest first.
    (g.status = 'won') desc,
    g.score asc nulls last,
    g.finished_at asc
  limit 100;
$$;

revoke execute on function public.daily_game_results(text, date) from public, anon;
grant execute on function public.daily_game_results(text, date) to authenticated;
