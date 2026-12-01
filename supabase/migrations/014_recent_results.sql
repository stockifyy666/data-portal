-- =============================================================================
-- Migration: 014_recent_results
-- Run once in Supabase → SQL Editor.
-- Returns announcement items that carry financial results (item.results) published
-- on or after p_since (ISO date), for the Announcements → Results tab.
-- Server (service role) only.
-- =============================================================================

create or replace function public.recent_result_items(p_since text)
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
  where jsonb_typeof(e.item -> 'results') = 'object'
    and left(e.item ->> 'date', 10) >= p_since;
$$;

revoke all on function public.recent_result_items(text) from public, anon, authenticated;
grant execute on function public.recent_result_items(text) to service_role;
