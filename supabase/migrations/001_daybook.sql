-- Daybook backend: accounts, items and sharing with chosen people.
-- Run this once in your Supabase project: Dashboard → SQL Editor → New query → paste → Run.
-- Safe by design: Row Level Security means each person only ever sees their own items and
-- the items someone explicitly shared with them.

-- ---------- tables ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  email text not null unique,
  display_name text not null default '' check (length(display_name) <= 80),
  created_at timestamptz not null default now()
);

create table if not exists public.items (
  id uuid primary key,
  owner uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('plan','list','routine','habit','wallet','menu','recipe','note')),
  title text not null default '' check (length(title) <= 300),
  data jsonb not null default '{}'::jsonb check (pg_column_size(data) < 3000000),
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists items_owner_updated on public.items(owner, updated_at);
create index if not exists items_updated on public.items(updated_at);

create table if not exists public.item_shares (
  item_id uuid not null references public.items on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  can_edit boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (item_id, user_id)
);
create index if not exists item_shares_user on public.item_shares(user_id);

create table if not exists public.contacts (
  owner uuid not null default auth.uid() references auth.users on delete cascade,
  contact_id uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (owner, contact_id),
  check (owner <> contact_id)
);

-- ---------- helpers (security definer so policies don't recurse) ----------
create or replace function public.is_item_owner(i uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from items where id = i and owner = auth.uid());
$$;

create or replace function public.is_connected(other uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select other = auth.uid()
    or exists (select 1 from contacts where (owner = auth.uid() and contact_id = other) or (owner = other and contact_id = auth.uid()))
    or exists (select 1 from item_shares s join items i on i.id = s.item_id
               where (i.owner = auth.uid() and s.user_id = other) or (i.owner = other and s.user_id = auth.uid()));
$$;

-- A profile row for every new account.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, display_name)
  values (new.id, lower(new.email), coalesce(left(new.raw_user_meta_data->>'display_name', 80), ''))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Server owns timestamps and ownership; people with edit access can't take over or delete.
create or replace function public.items_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.owner := auth.uid();
  else
    new.owner := old.owner;
    new.created_at := old.created_at;
    new.kind := old.kind;
    if old.owner <> auth.uid() then new.deleted := old.deleted; end if;
  end if;
  new.updated_at := clock_timestamp();
  return new;
end $$;
drop trigger if exists items_guard on public.items;
create trigger items_guard before insert or update on public.items for each row execute function public.items_guard();

-- Sharing or unsharing bumps the item so the other person's next sync picks it up.
create or replace function public.touch_item() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update items set updated_at = clock_timestamp() where id = coalesce(new.item_id, old.item_id);
  return null;
end $$;
drop trigger if exists item_shares_touch on public.item_shares;
create trigger item_shares_touch after insert or update or delete on public.item_shares for each row execute function public.touch_item();

-- ---------- table access for the API (needed when "Grant API access to new tables" is off) ----------
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.items, public.item_shares, public.contacts to authenticated;
grant select, update on public.profiles to authenticated;
revoke all on public.items, public.item_shares, public.contacts, public.profiles from anon;

-- ---------- row level security ----------
alter table public.profiles enable row level security;
alter table public.items enable row level security;
alter table public.item_shares enable row level security;
alter table public.contacts enable row level security;

drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated using (public.is_connected(id));
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists items_read on public.items;
create policy items_read on public.items for select to authenticated using (
  owner = auth.uid() or exists (select 1 from public.item_shares s where s.item_id = id and s.user_id = auth.uid()));
drop policy if exists items_insert on public.items;
create policy items_insert on public.items for insert to authenticated with check (owner = auth.uid());
drop policy if exists items_update on public.items;
create policy items_update on public.items for update to authenticated using (
  owner = auth.uid() or exists (select 1 from public.item_shares s where s.item_id = id and s.user_id = auth.uid() and s.can_edit));
drop policy if exists items_delete on public.items;
create policy items_delete on public.items for delete to authenticated using (owner = auth.uid());

drop policy if exists shares_read on public.item_shares;
create policy shares_read on public.item_shares for select to authenticated using (user_id = auth.uid() or public.is_item_owner(item_id));
drop policy if exists shares_insert on public.item_shares;
create policy shares_insert on public.item_shares for insert to authenticated with check (public.is_item_owner(item_id) and user_id <> auth.uid());
drop policy if exists shares_update on public.item_shares;
create policy shares_update on public.item_shares for update to authenticated using (public.is_item_owner(item_id));
drop policy if exists shares_delete on public.item_shares;
create policy shares_delete on public.item_shares for delete to authenticated using (public.is_item_owner(item_id) or user_id = auth.uid());

drop policy if exists contacts_all on public.contacts;
create policy contacts_all on public.contacts for all to authenticated using (owner = auth.uid()) with check (owner = auth.uid());

-- ---------- functions the app calls ----------
-- Everything this person can see that changed since `since`, with their edit right and the owner's name.
create or replace function public.pull_items(since timestamptz default null)
returns table (id uuid, owner uuid, kind text, title text, data jsonb, deleted boolean, updated_at timestamptz, can_edit boolean, owner_name text)
language sql stable security invoker set search_path = public as $$
  select i.id, i.owner, i.kind, i.title, i.data, i.deleted, i.updated_at,
         coalesce((select s.can_edit from item_shares s where s.item_id = i.id and s.user_id = auth.uid()), false),
         (select p.display_name from profiles p where p.id = i.owner)
  from items i
  where since is null or i.updated_at > since
  order by i.updated_at
  limit 500;
$$;

-- Find someone by the exact email they signed up with (to add them to your people).
create or replace function public.find_person(p_email text)
returns table (id uuid, display_name text)
language sql stable security definer set search_path = public as $$
  select p.id, p.display_name from profiles p
  where p.email = lower(trim(p_email)) and p.id <> auth.uid() and auth.uid() is not null
  limit 1;
$$;

-- Your people: those you added, plus anyone who shared something with you.
create or replace function public.my_people()
returns table (id uuid, display_name text, email text, added boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.display_name, p.email, true from contacts c join profiles p on p.id = c.contact_id where c.owner = auth.uid()
  union
  select p.id, p.display_name, p.email, false from item_shares s join items i on i.id = s.item_id join profiles p on p.id = i.owner
  where s.user_id = auth.uid() and i.owner not in (select contact_id from contacts where owner = auth.uid());
$$;

grant execute on function public.pull_items(timestamptz), public.find_person(text), public.my_people() to authenticated;
revoke execute on function public.find_person(text), public.my_people(), public.pull_items(timestamptz) from anon;
