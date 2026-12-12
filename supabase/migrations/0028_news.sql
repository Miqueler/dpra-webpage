-- The bulletin becomes News: the weekly bulletin is still published there,
-- and writers (the bulletin editors of 0012, and admins) can post other
-- kinds of news too: updates to the website, and announcements.
--
-- The table keeps its name, bulletins, and the existing issues become posts
-- of kind 'bulletin'.

alter table public.bulletins
  add column if not exists kind text not null default 'bulletin'
  check (kind in ('bulletin', 'update', 'announcement'));

create index if not exists bulletins_kind_created_at_idx
  on public.bulletins (kind, created_at desc);

-- post_bulletin and update_bulletin take the kind as an extra, optional
-- argument. The old versions are dropped first, so a call with the old
-- arguments still finds exactly one function.
drop function if exists public.post_bulletin(text, text);
drop function if exists public.update_bulletin(uuid, text, text);

create or replace function public.post_bulletin(
  bulletin_title text,
  bulletin_body text,
  bulletin_kind text default 'bulletin'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_id uuid;
begin
  if auth.uid() is null or not public.can_post_bulletin(auth.uid()) then
    raise exception 'Only news writers may post news.';
  end if;

  insert into public.bulletins (title, body, kind, author_id, author_username)
  select btrim(bulletin_title), btrim(bulletin_body), coalesce(bulletin_kind, 'bulletin'), p.id, p.username
  from public.profiles p
  where p.id = auth.uid()
  returning id into new_id;

  return new_id;
exception
  when check_violation or not_null_violation then
    raise exception 'A post needs a title (up to 120 characters), a body and a known kind.';
end;
$$;

-- A null kind keeps the post's kind.
create or replace function public.update_bulletin(
  bulletin_id uuid,
  bulletin_title text,
  bulletin_body text,
  bulletin_kind text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  target public.bulletins;
begin
  select * into target from public.bulletins where id = bulletin_id;
  if not found then
    raise exception 'Unknown post.';
  end if;

  if not (
    exists (select 1 from public.profiles where id = auth.uid() and is_admin)
    or (target.author_id = auth.uid() and public.can_post_bulletin(auth.uid()))
  ) then
    raise exception 'Only its author or the Commissariat may edit this post.';
  end if;

  update public.bulletins
  set title = btrim(bulletin_title),
      body = btrim(bulletin_body),
      kind = coalesce(bulletin_kind, kind),
      updated_at = now()
  where id = bulletin_id;
exception
  when check_violation or not_null_violation then
    raise exception 'A post needs a title (up to 120 characters), a body and a known kind.';
end;
$$;

revoke execute on function public.post_bulletin(text, text, text) from public, anon;
revoke execute on function public.update_bulletin(uuid, text, text, text) from public, anon;
grant execute on function public.post_bulletin(text, text, text) to authenticated;
grant execute on function public.update_bulletin(uuid, text, text, text) to authenticated;
