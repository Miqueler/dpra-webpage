-- How big the database is, for the admin page to show next to the photo
-- storage. Supabase's free plan allows 500 MB of database.

create or replace function public.database_usage()
returns bigint
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'Only the Commissariat may read the storage report.';
  end if;

  return pg_database_size(current_database());
end;
$$;

revoke execute on function public.database_usage() from public, anon;
grant execute on function public.database_usage() to authenticated;
