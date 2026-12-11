-- Likes on sticker conquests. Each citizen may like a spot once; the count is
-- kept on the spot itself, so the feed can be sorted by it.

alter table public.sticker_spots
  add column if not exists like_count integer not null default 0 check (like_count >= 0);

create index if not exists sticker_spots_like_count_idx
  on public.sticker_spots (like_count desc, created_at desc);

create table if not exists public.sticker_likes (
  spot_id uuid not null references public.sticker_spots (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (spot_id, user_id)
);

create index if not exists sticker_likes_user_idx on public.sticker_likes (user_id);

alter table public.sticker_likes enable row level security;

-- A citizen sees their own likes, to show which posts they have liked; the
-- totals are on sticker_spots.like_count.
create policy "citizens see their own likes"
  on public.sticker_likes for select
  to authenticated
  using (user_id = auth.uid());

-- No insert/update/delete policies: written only by toggle_sticker_like().

-- Likes the spot, or takes the like back if it was already liked. Returns
-- whether the citizen now likes it and the spot's new total.
create or replace function public.toggle_sticker_like(spot uuid)
returns table (liked boolean, likes integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  now_liked boolean;
  total integer;
begin
  if auth.uid() is null then
    raise exception 'Only citizens may like conquests.';
  end if;

  -- Locked, so likes sent at once all count.
  perform 1 from public.sticker_spots s where s.id = spot for update;
  if not found then
    raise exception 'Unknown sticker spot.';
  end if;

  delete from public.sticker_likes l where l.spot_id = spot and l.user_id = auth.uid();
  if found then
    now_liked := false;
    update public.sticker_spots s set like_count = s.like_count - 1 where s.id = spot
      returning s.like_count into total;
  else
    insert into public.sticker_likes (spot_id, user_id) values (spot, auth.uid());
    now_liked := true;
    update public.sticker_spots s set like_count = s.like_count + 1 where s.id = spot
      returning s.like_count into total;
  end if;

  return query select now_liked, total;
end;
$$;

revoke execute on function public.toggle_sticker_like(uuid) from public, anon;
grant execute on function public.toggle_sticker_like(uuid) to authenticated;
