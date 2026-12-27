-- NEX-03: Block suspended users from updating profiles or self-reactivating via PostgREST.

drop policy if exists "profiles_update_own" on public.profiles;

create policy "profiles_update_own"
  on public.profiles for update to authenticated
  using (
    (id = auth.uid() and is_active = true)
    or public.has_permission(auth.uid(), 'nexus.admin')
  )
  with check (
    (id = auth.uid() and is_active = true)
    or public.has_permission(auth.uid(), 'nexus.admin')
  );

create or replace function public.prevent_non_admin_is_active_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.is_active is distinct from old.is_active
     and auth.uid() is not null
     and not public.has_permission(auth.uid(), 'nexus.admin') then
    raise exception 'Only nexus.admin may change profiles.is_active'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_prevent_non_admin_is_active_change on public.profiles;

create trigger trg_prevent_non_admin_is_active_change
  before update on public.profiles
  for each row execute function public.prevent_non_admin_is_active_change();

revoke execute on function public.prevent_non_admin_is_active_change() from public, anon, authenticated;
