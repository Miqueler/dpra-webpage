-- The weekly bulletin (butlletí de la setmana).
-- Anyone, signed in or not, can read it. Admins can always post, and they can
-- name other citizens bulletin editors, who can post too. Editors can edit and
-- delete their own issues; admins can edit and delete any issue.

-- ---------------------------------------------------------------------------
-- bulletin_editors — who may post besides the Commissariat
-- ---------------------------------------------------------------------------
-- Its own table rather than a column on profiles, so the column protection on
-- profiles and admin_citizens() stay as they are.
create table if not exists public.bulletin_editors (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  granted_by uuid references public.profiles (id) on delete set null,
  granted_at timestamptz not null default now()
);

alter table public.bulletin_editors enable row level security;

create policy "citizens see who edits the bulletin"
  on public.bulletin_editors for select
  to authenticated
  using (true);

-- No insert/update/delete policies: changed only through set_bulletin_editor().

create or replace function public.can_post_bulletin(target_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles where id = target_user and is_admin)
      or exists (select 1 from public.bulletin_editors where user_id = target_user);
$$;

create or replace function public.set_bulletin_editor(target_user uuid, allowed boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'Only the Commissariat may appoint bulletin editors.';
  end if;

  if allowed is null then
    raise exception 'A citizen either edits the bulletin or does not.';
  end if;

  if not exists (select 1 from public.profiles where id = target_user) then
    raise exception 'Unknown citizen.';
  end if;

  if allowed then
    insert into public.bulletin_editors (user_id, granted_by)
    values (target_user, auth.uid())
    on conflict (user_id) do nothing;
  else
    delete from public.bulletin_editors where user_id = target_user;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- bulletins — the issues themselves
-- ---------------------------------------------------------------------------
create table if not exists public.bulletins (
  id uuid primary key default gen_random_uuid(),
  -- The Monday of the week the issue was posted in.
  week_of date not null default date_trunc('week', now())::date,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  body text not null check (char_length(btrim(body)) between 1 and 20000),
  author_id uuid references public.profiles (id) on delete set null,
  -- Kept with the issue so visitors, who cannot read profiles, see the byline,
  -- and so it survives the author being deleted.
  author_username text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists bulletins_created_at_idx
  on public.bulletins (created_at desc);

alter table public.bulletins enable row level security;

create policy "anyone reads the bulletin"
  on public.bulletins for select
  to anon, authenticated
  using (true);

-- No insert/update/delete policies: written only through the functions below.

create or replace function public.post_bulletin(bulletin_title text, bulletin_body text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_id uuid;
begin
  if auth.uid() is null or not public.can_post_bulletin(auth.uid()) then
    raise exception 'Only bulletin editors may post the bulletin.';
  end if;

  insert into public.bulletins (title, body, author_id, author_username)
  select btrim(bulletin_title), btrim(bulletin_body), p.id, p.username
  from public.profiles p
  where p.id = auth.uid()
  returning id into new_id;

  return new_id;
exception
  when check_violation or not_null_violation then
    raise exception 'A bulletin needs a title (up to 120 characters) and a body.';
end;
$$;

create or replace function public.update_bulletin(
  bulletin_id uuid,
  bulletin_title text,
  bulletin_body text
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
    raise exception 'Unknown bulletin.';
  end if;

  if not (
    exists (select 1 from public.profiles where id = auth.uid() and is_admin)
    or (target.author_id = auth.uid() and public.can_post_bulletin(auth.uid()))
  ) then
    raise exception 'Only its author or the Commissariat may edit this bulletin.';
  end if;

  update public.bulletins
  set title = btrim(bulletin_title), body = btrim(bulletin_body), updated_at = now()
  where id = bulletin_id;
exception
  when check_violation or not_null_violation then
    raise exception 'A bulletin needs a title (up to 120 characters) and a body.';
end;
$$;

create or replace function public.delete_bulletin(bulletin_id uuid)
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
    raise exception 'Unknown bulletin.';
  end if;

  if not (
    exists (select 1 from public.profiles where id = auth.uid() and is_admin)
    or (target.author_id = auth.uid() and public.can_post_bulletin(auth.uid()))
  ) then
    raise exception 'Only its author or the Commissariat may delete this bulletin.';
  end if;

  delete from public.bulletins where id = bulletin_id;
end;
$$;

revoke execute on function public.can_post_bulletin(uuid) from public, anon;
revoke execute on function public.set_bulletin_editor(uuid, boolean) from public, anon;
revoke execute on function public.post_bulletin(text, text) from public, anon;
revoke execute on function public.update_bulletin(uuid, text, text) from public, anon;
revoke execute on function public.delete_bulletin(uuid) from public, anon;
grant execute on function public.can_post_bulletin(uuid) to authenticated;
grant execute on function public.set_bulletin_editor(uuid, boolean) to authenticated;
grant execute on function public.post_bulletin(text, text) to authenticated;
grant execute on function public.update_bulletin(uuid, text, text) to authenticated;
grant execute on function public.delete_bulletin(uuid) to authenticated;
