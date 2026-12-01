-- Conversation on a feedback item: any number of messages from the admin team and
-- from the user who sent it. Access only through the API (service role); RLS on, no policies.

create table if not exists public.feedback_messages (
  id           uuid primary key default gen_random_uuid(),
  feedback_id  uuid not null references public.feedback(id) on delete cascade,
  author       text not null check (author in ('admin', 'user')),
  author_email text,
  body         text not null check (char_length(body) between 1 and 5000),
  created_at   timestamptz not null default now()
);

create index if not exists feedback_messages_feedback_idx on public.feedback_messages (feedback_id, created_at);

alter table public.feedback_messages enable row level security;

-- Carry over existing single admin notes as the first admin message
insert into public.feedback_messages (feedback_id, author, body, created_at)
select f.id, 'admin', f.admin_note, coalesce(f.admin_note_at, f.created_at)
from public.feedback f
where f.admin_note is not null and f.admin_note <> ''
  and not exists (select 1 from public.feedback_messages m where m.feedback_id = f.id);
