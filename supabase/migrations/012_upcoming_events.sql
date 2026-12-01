-- =============================================================================
-- Migration: 012_upcoming_events
-- Run once in Supabase → SQL Editor.
--
-- Returns only the announcement / payout items that have an upcoming date, so the
-- Announcements page doesn't have to download ~45k items and filter them in Node.
--   • announcements.data[]            items whose meeting date (or revised date),
--                                      ex-date or book-closure end is in range
--   • company_profiles (kind payouts)  items whose ex-date or book-closure end is in range
-- Dates are compared as ISO text (YYYY-MM-DD) after a format check, so a malformed
-- date in the feed (e.g. '205-06-20') is skipped instead of raising an error.
-- Server (service role) only — same as the tables it reads.
-- =============================================================================

create or replace function public.upcoming_announcement_items(p_from text, p_to text)
returns table (source text, symbol text, item jsonb)
language sql
stable
security definer
set search_path = public
as $$
  with ann as (
    select a.symbol, e.item
    from announcements a
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(a.data) = 'array' then a.data else '[]'::jsonb end
    ) as e(item)
  ),
  pay as (
    select c.symbol, e.item
    from company_profiles c
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(c.data) = 'array' then c.data else '[]'::jsonb end
    ) as e(item)
    where c.kind = 'payouts'
  )
  select 'announcements', symbol, item from ann
  where exists (
    select 1 from (values
      (item -> 'meeting' ->> 'date'),
      (item -> 'meeting' ->> 'revised_date'),
      (item -> 'payouts' ->> 'ex_date'),
      (item -> 'payouts' ->> 'book_closure_to')
    ) v(d)
    where v.d ~ '^\d{4}-\d{2}-\d{2}$' and v.d between p_from and p_to
  )
  union all
  select 'payouts', symbol, item from pay
  where exists (
    select 1 from (values
      (item -> 'payouts' ->> 'ex_date'),
      (item -> 'payouts' ->> 'book_closure_to')
    ) v(d)
    where v.d ~ '^\d{4}-\d{2}-\d{2}$' and v.d between p_from and p_to
  );
$$;

revoke all on function public.upcoming_announcement_items(text, text) from public, anon, authenticated;
grant execute on function public.upcoming_announcement_items(text, text) to service_role;
