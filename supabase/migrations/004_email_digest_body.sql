-- The email itself next to its summary, so Yliop can show it in a popup (for example when an
-- event in "Upcoming events" came from an email). Written by the email assistant, read-only
-- for the app (only the owner's rows; the app can only change "seen").
alter table public.email_digest add column if not exists body text not null default '' check (length(body) <= 20000);
alter table public.email_digest add column if not exists attachments jsonb not null default '[]'::jsonb
  check (jsonb_typeof(attachments) = 'array' and jsonb_array_length(attachments) <= 30);
