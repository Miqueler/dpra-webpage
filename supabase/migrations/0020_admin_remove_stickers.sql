-- Admins can see every citizen's sticker album and take stickers out of it.
-- A sticker bought in the shop is removed without refunding its coins; an
-- admin who wants to refund it grants the coins separately.

create policy "admins read every album"
  on public.citizen_stickers for select
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.is_admin
    )
  );

create or replace function public.remove_sticker(target_user uuid, sticker_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'Only the Commissariat may confiscate stickers.';
  end if;

  delete from public.citizen_stickers
  where user_id = target_user and sticker = sticker_id;
end;
$$;

revoke execute on function public.remove_sticker(uuid, text) from public, anon;
grant execute on function public.remove_sticker(uuid, text) to authenticated;
