-- Newspeak in every language: a citizen can play each language's word of the
-- day, and each language has its own results. The other games stay at one a
-- day, whatever the language they were played in.

alter table public.game_sessions drop constraint if exists game_sessions_pkey;
alter table public.game_sessions add primary key (user_id, game, day, locale);

create unique index if not exists game_sessions_one_a_day_idx
  on public.game_sessions (user_id, game, day)
  where game <> 'newspeak';

drop index if exists public.game_sessions_day_idx;
create index if not exists game_sessions_day_idx on public.game_sessions (game, day, locale);

-- A day's finished games, best first, without the moves. For Newspeak, pass
-- the language: each one has its own results. Null counts every language.
drop function if exists public.daily_game_results(text, date);

create or replace function public.daily_game_results(
  game_slug text,
  game_day date,
  game_locale text default null
)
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
    and (game_locale is null or g.locale = game_locale)
    and g.status <> 'playing'
    and auth.uid() is not null
  order by
    -- The Five-Year Plan has a score when lost too: closest first.
    (g.status = 'won') desc,
    g.score asc nulls last,
    g.finished_at asc
  limit 100;
$$;

revoke execute on function public.daily_game_results(text, date, text) from public, anon;
grant execute on function public.daily_game_results(text, date, text) to authenticated;
