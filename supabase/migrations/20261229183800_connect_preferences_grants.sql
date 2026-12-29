-- Connect: grant minimum DML privileges on connect_preferences to authenticated.
-- Existing RLS policies (prefs_select_own, prefs_upsert_own, prefs_update_own)
-- already restrict every row to user_id = auth.uid().
grant select, insert, update on table public.connect_preferences to authenticated;
