-- The day's results in each game also name who each citizen is and their
-- profile picture, so the page can show it with the hat they wear.
-- A function's result columns cannot change in place: it is dropped first.

drop function if exists public.daily_game_results(text, date, text);

create function public.daily_game_results(
  game_slug text,
  game_day date,
  game_locale text default null
)
returns table (
  user_id uuid,
  username text,
  avatar_url text,
  status text,
  score integer,
  finished_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select g.user_id, p.username, p.avatar_url, g.status, g.score, g.finished_at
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
