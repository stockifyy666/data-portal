-- =============================================================================
-- Migration: 015_recent_announcements
-- Run once in Supabase → SQL Editor.
-- Returns every announcement item published on or after p_since (ISO date), for the
-- Announcements → "Announcements" tab (other announcements of the last 30 days).
-- Server (service role) only.
-- =============================================================================

create or replace function public.recent_announcement_items(p_since text)
returns table (symbol text, item jsonb)
language sql
stable
security definer
set search_path = public
as $$
  select a.symbol, e.item
  from announcements a
  cross join lateral jsonb_array_elements(
    case when jsonb_typeof(a.data) = 'array' then a.data else '[]'::jsonb end
  ) as e(item)
  where left(e.item ->> 'date', 10) >= p_since;
$$;

revoke all on function public.recent_announcement_items(text) from public, anon, authenticated;
grant execute on function public.recent_announcement_items(text) to service_role;
