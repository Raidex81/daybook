-- Which inbox an important email arrived in (e.g. rifgatedev@gmail.com), so the Yliop card can
-- show emails from several accounts and say which one each came to. Empty = the main inbox.
-- Applied 2026-12-21. Read through the existing table-level SELECT grant; only the assistant
-- (service role) writes it. The "seen" column stays the only one signed-in people can change.
alter table public.email_digest add column if not exists account text not null default ''
  check (char_length(account) <= 320);
comment on column public.email_digest.account is 'Email address the message was sent to (blank = main inbox). Written by the email assistant only.';
