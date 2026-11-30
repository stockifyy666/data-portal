-- Client feedback: message + optional screenshots. Only admins read it.
-- All access goes through the API with the service role (RLS on, no policies →
-- no user can read or write this table directly, not even their own rows).

create table if not exists public.feedback (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid references auth.users(id) on delete set null,
  user_email   text,
  category     text not null default 'other' check (category in ('bug', 'data', 'idea', 'other')),
  message      text not null check (char_length(message) between 1 and 5000),
  screenshots  text[] not null default '{}',     -- storage paths in the private 'feedback' bucket
  page         text,                             -- page the user was on
  status       text not null default 'new' check (status in ('new', 'read', 'resolved')),
  created_at   timestamptz not null default now()
);

create index if not exists feedback_created_at_idx on public.feedback (created_at desc);

-- If the table was already created from an earlier version of this file
alter table public.feedback add column if not exists
  category text not null default 'other' check (category in ('bug', 'data', 'idea', 'other'));

alter table public.feedback enable row level security;

-- Private bucket for screenshots (no public URLs; admins view via short-lived signed URLs)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('feedback', 'feedback', false, 5242880, array['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
on conflict (id) do nothing;
