-- Yliop 1.9: tighter rules for the cloud (December 2026).

-- 1. Nobody signed out gets anything; signed-in people only get the plain row operations
--    (no TRUNCATE, which ignores row-level security, no triggers, no references).
revoke all on table public.items, public.item_shares, public.profiles, public.contacts from anon;
revoke truncate, trigger, references on table public.items, public.item_shares, public.profiles, public.contacts from authenticated;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke truncate, trigger, references on tables from authenticated;
alter default privileges in schema public revoke execute on functions from public, anon;

-- 2. A share can only change "can edit": it can't be moved to another item or another person.
create or replace function public.shares_guard() returns trigger language plpgsql set search_path = public as $$
begin
  if new.item_id <> old.item_id or new.user_id <> old.user_id then
    raise exception 'A share can''t be moved to another item or person';
  end if;
  new.created_at := old.created_at;
  return new;
end $$;
drop trigger if exists item_shares_guard on public.item_shares;
create trigger item_shares_guard before update on public.item_shares for each row execute function public.shares_guard();
drop policy if exists shares_update on public.item_shares;
create policy shares_update on public.item_shares for update to authenticated
  using (public.is_item_owner(item_id)) with check (public.is_item_owner(item_id) and user_id <> auth.uid());

-- 3. People can change only their display name, never the email others find them by.
revoke update on table public.profiles from authenticated;
grant update (display_name) on table public.profiles to authenticated;

-- 4. Functions: nothing callable without signing in; trigger functions not callable at all.
revoke execute on all functions in schema public from public, anon;
revoke execute on function public.handle_new_user(), public.items_guard(), public.touch_item(), public.shares_guard(), public.rls_auto_enable() from authenticated;
grant execute on function public.find_person(text), public.my_people(), public.is_connected(uuid), public.is_item_owner(uuid), public.pull_items(timestamptz) to authenticated;

-- 5. Finding a person by email: a real email only, and at most 30 look-ups an hour per person
--    (so nobody can test thousands of addresses to see who uses Yliop).
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table if not exists private.find_log (who uuid not null, at timestamptz not null default now());
create index if not exists find_log_who_at on private.find_log (who, at);
create or replace function public.find_person(p_email text)
returns table(id uuid, display_name text) language plpgsql security definer set search_path = public as $$
declare e text := lower(trim(coalesce(p_email, '')));
begin
  if auth.uid() is null then return; end if;
  if length(e) > 254 or e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return; end if;
  delete from private.find_log where at < now() - interval '1 day';
  if (select count(*) from private.find_log f where f.who = auth.uid() and f.at > now() - interval '1 hour') >= 30 then
    raise exception 'Too many searches. Try again in an hour.';
  end if;
  insert into private.find_log (who) values (auth.uid());
  return query select p.id, p.display_name from profiles p where p.email = e and p.id <> auth.uid() limit 1;
end $$;
revoke execute on function public.find_person(text) from public, anon;
grant execute on function public.find_person(text) to authenticated;

-- 6. You can't add yourself as a contact (also enforced by the policy now).
drop policy if exists contacts_all on public.contacts;
create policy contacts_all on public.contacts for all to authenticated
  using (owner = auth.uid()) with check (owner = auth.uid() and contact_id <> auth.uid());
