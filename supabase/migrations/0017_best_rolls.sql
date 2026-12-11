-- The best ATZAR rolls of the day, the week and all time, for the ranking on
-- /atzar. Each citizen appears once per list, with their best roll in it:
-- the number rolled, its score and who rolled it.
--
-- Play history is otherwise private, so, like leaderboard_rows(), this is a
-- security-definer function that returns only these columns, and only to
-- logged-in citizens. The day and the week (from Monday) are Barcelona's.

create or replace function public.best_rolls(period text, max_rows integer default 5)
returns table (
  username text,
  avatar_url text,
  score integer,
  roll bigint,
  played_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select best.username, best.avatar_url, best.score, best.roll, best.played_at
  from (
    select distinct on (r.user_id)
      p.username,
      p.avatar_url,
      r.score,
      case
        when jsonb_typeof(r.payload -> 'number') = 'number'
          then (r.payload ->> 'number')::numeric::bigint
      end as roll,
      r.played_at
    from public.rng_sessions r
    join public.profiles p on p.id = r.user_id
    where r.score is not null
      and auth.uid() is not null
      and (
        period = 'all'
        or (
          period = 'day'
          and r.played_at >= date_trunc('day', now() at time zone 'Europe/Madrid') at time zone 'Europe/Madrid'
        )
        or (
          period = 'week'
          and r.played_at >= date_trunc('week', now() at time zone 'Europe/Madrid') at time zone 'Europe/Madrid'
        )
      )
    order by r.user_id, r.score desc, r.played_at asc
  ) best
  order by best.score desc, best.played_at asc
  limit least(greatest(max_rows, 1), 50);
$$;

revoke execute on function public.best_rolls(text, integer) from public, anon;
grant execute on function public.best_rolls(text, integer) to authenticated;
