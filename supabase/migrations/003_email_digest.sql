-- Important emails on the home screen.
-- A trusted job (the email assistant, using the service role) writes a short summary of each
-- important email here. The app only reads its owner's rows and can mark one as seen.
-- Nobody using the public anon key can add, change or read anyone else's rows.

create table if not exists public.email_digest (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users on delete cascade,
  thread_id text not null check (length(thread_id) between 1 and 64),
  subject text not null default '' check (length(subject) <= 300),
  sender text not null default '' check (length(sender) <= 200),
  received_at timestamptz not null,
  summary text not null default '' check (length(summary) <= 2000),
  tag text not null default '' check (length(tag) <= 40),
  gmail_url text not null check (gmail_url like 'https://mail.google.com/%' and length(gmail_url) <= 500),
  seen boolean not null default false,
  created_at timestamptz not null default now(),
  unique (owner, thread_id)
);
create index if not exists email_digest_owner_received on public.email_digest(owner, received_at desc);

alter table public.email_digest enable row level security;

drop policy if exists email_digest_read on public.email_digest;
create policy email_digest_read on public.email_digest
  for select to authenticated using (owner = (select auth.uid()));

drop policy if exists email_digest_mark_seen on public.email_digest;
create policy email_digest_mark_seen on public.email_digest
  for update to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));

revoke all on public.email_digest from anon, authenticated;
grant select on public.email_digest to authenticated;
grant update (seen) on public.email_digest to authenticated;
