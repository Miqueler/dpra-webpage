-- Operation Sticker Takeover: citizens photograph the places they have
-- stuck the Party's stickers. Each spot has a photo, where it is and how many
-- stickers went up there. Citizens see every spot, on a map and as a list of
-- recent photos; admins can delete spots and see how much storage the photos
-- take up.

-- ---------------------------------------------------------------------------
-- the bucket
-- ---------------------------------------------------------------------------
-- Public, so the photos are served straight from the CDN and cached by the
-- browser. The file names are random, and only signed-in citizens can list
-- the spots, so a photo is found only through the site. The browser shrinks
-- photos to WebP (or JPEG) well under the limit before uploading them.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sticker-photos', 'sticker-photos', true, 1048576, array['image/webp', 'image/jpeg'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- A citizen uploads only into their own folder: <user id>/<random>.webp
create policy "citizens upload sticker photos to their own folder"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'sticker-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- The Storage API reads an object back when it deletes it.
create policy "citizens see sticker photos"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'sticker-photos');

-- ---------------------------------------------------------------------------
-- sticker_spots
-- ---------------------------------------------------------------------------
create table if not exists public.sticker_spots (
  id uuid primary key default gen_random_uuid(),
  -- Set to null when the citizen is deleted: the stickers are still on the wall.
  user_id uuid references public.profiles (id) on delete set null,
  author_username text not null,
  photo_path text not null unique,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  -- How far off the phone said its position might be, in metres.
  accuracy_m real check (accuracy_m is null or accuracy_m >= 0),
  sticker_count integer not null default 1 check (sticker_count between 1 and 500),
  created_at timestamptz not null default now()
);

create index if not exists sticker_spots_created_at_idx
  on public.sticker_spots (created_at desc);

alter table public.sticker_spots enable row level security;

create policy "citizens see every sticker spot"
  on public.sticker_spots for select
  to authenticated
  using (true);

-- No insert/update/delete policies: written only through the functions below.

-- A citizen may take back a photo of their own that no spot uses: the browser
-- does that when saving the spot fails after the upload. Admins may delete any
-- photo, which they do after deleting its spot.
create policy "sticker photos are deleted by their uploader while unused, or by admins"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'sticker-photos'
    and (
      exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin)
      or (
        (storage.foldername(name))[1] = auth.uid()::text
        and not exists (select 1 from public.sticker_spots s where s.photo_path = name)
      )
    )
  );

create or replace function public.post_sticker_spot(
  photo text,
  lat double precision,
  lng double precision,
  accuracy real default null,
  stickers integer default 1
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  me public.profiles;
  new_id uuid;
begin
  select * into me from public.profiles where id = auth.uid();
  if not found then
    raise exception 'Only citizens may report sticker spots.';
  end if;

  if photo is null or split_part(photo, '/', 1) <> me.id::text
    or not exists (
      select 1 from storage.objects o
      where o.bucket_id = 'sticker-photos' and o.name = photo
    )
  then
    raise exception 'Upload the photo before reporting the spot.';
  end if;

  insert into public.sticker_spots
    (user_id, author_username, photo_path, latitude, longitude, accuracy_m, sticker_count)
  values
    (me.id, me.username, photo, lat, lng, accuracy, coalesce(stickers, 1))
  returning id into new_id;

  return new_id;
exception
  when unique_violation then
    raise exception 'That photo is already on the map.';
  when check_violation or not_null_violation then
    raise exception 'A spot needs a valid location and between 1 and 500 stickers.';
end;
$$;

-- Deletes the spot and returns its photo's path, for the caller to delete from
-- storage. Direct deletes from storage.objects are blocked on Supabase, so the
-- photo itself goes through the Storage API.
create or replace function public.delete_sticker_spot(spot_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  removed text;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'Only the Commissariat may remove sticker spots.';
  end if;

  delete from public.sticker_spots where id = spot_id returning photo_path into removed;
  if removed is null then
    raise exception 'Unknown sticker spot.';
  end if;

  return removed;
end;
$$;

-- How much of the project's storage the photos use. Photos no spot uses
-- (an upload whose spot was never saved, or whose removal failed) are counted
-- separately.
create or replace function public.sticker_storage_usage()
returns table (photos integer, bytes bigint, unused_photos integer, unused_bytes bigint)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'Only the Commissariat may read the storage report.';
  end if;

  return query
  select
    count(*)::integer,
    coalesce(sum((o.metadata ->> 'size')::bigint), 0)::bigint,
    (count(*) filter (where s.id is null))::integer,
    coalesce(sum((o.metadata ->> 'size')::bigint) filter (where s.id is null), 0)::bigint
  from storage.objects o
  left join public.sticker_spots s on s.photo_path = o.name
  where o.bucket_id = 'sticker-photos';
end;
$$;

-- Photos no spot uses, for the admin page to delete through the Storage API.
-- Anything from the last hour is left alone: its spot may still be on its way.
create or replace function public.unused_sticker_photos()
returns setof text
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'Only the Commissariat may clean up the photo store.';
  end if;

  return query
  select o.name
  from storage.objects o
  where o.bucket_id = 'sticker-photos'
    and o.created_at < now() - interval '1 hour'
    and not exists (select 1 from public.sticker_spots s where s.photo_path = o.name)
  order by o.created_at;
end;
$$;

revoke execute on function public.unused_sticker_photos() from public, anon;
grant execute on function public.unused_sticker_photos() to authenticated;
revoke execute on function public.post_sticker_spot(text, double precision, double precision, real, integer) from public, anon;
revoke execute on function public.delete_sticker_spot(uuid) from public, anon;
revoke execute on function public.sticker_storage_usage() from public, anon;
grant execute on function public.post_sticker_spot(text, double precision, double precision, real, integer) to authenticated;
grant execute on function public.delete_sticker_spot(uuid) to authenticated;
grant execute on function public.sticker_storage_usage() to authenticated;
