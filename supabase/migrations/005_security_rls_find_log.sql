-- 2026-12-12 security check.
-- private.find_log is the rate-limit log of public.find_person (friend search, max 30 per hour).
-- Only that function (security definer, owned by postgres) uses it. RLS on with NO policies:
-- every API role is refused, the function keeps working (its owner bypasses RLS).
alter table private.find_log enable row level security;
revoke all on table private.find_log from public, anon, authenticated;
revoke all on schema private from public, anon, authenticated;

-- pg_net belongs in the extensions schema, not public (its functions stay in "net").
drop extension if exists pg_net;
create extension pg_net with schema extensions;
