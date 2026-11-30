-- Admin reply/note on a feedback item, shown to the user who sent it.
alter table public.feedback add column if not exists admin_note     text check (char_length(admin_note) <= 2000);
alter table public.feedback add column if not exists admin_note_at  timestamptz;
