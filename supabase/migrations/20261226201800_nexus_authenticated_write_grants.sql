-- NEX-03: Grant authenticated role write privileges required by Nexus suspend flow.
-- RLS policies remain enabled and enforce row-level authorization:
--   - public.profiles: profiles_update_own (+ trg_prevent_non_admin_is_active_change)
--   - public.audit_events: audit_insert_authenticated

grant update on table public.profiles to authenticated;
grant insert on table public.audit_events to authenticated;
