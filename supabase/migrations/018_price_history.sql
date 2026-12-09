-- 018: Daily price history (stocks and indices), stored once and kept current.
--
-- How it fills:
--   • The first time a symbol is needed, its full daily history is fetched ONCE from
--     Capital Stake (/3.0/market/eod) and saved here (lib/market/priceHistory.ts).
--   • After that, every trading day's close is merged in by /api/sync/price-history
--     (after market close), using the quotes and tickers feeds the app already loads.
--   • If a symbol falls behind (job missed), it is topped up with one EOD call.
--
-- Contract note: this is Capital Stake data. Display only, and it must be deleted
-- within 14 days if the Capital Stake contract ends:
--   truncate public.price_history, public.price_history_symbols;
--
-- Server only: RLS is on with no policies, so only the service role can read or write.

create table if not exists public.price_history (
  symbol  text    not null,
  d       date    not null,           -- trading day (PKT)
  open    numeric,
  high    numeric,
  low     numeric,
  close   numeric not null,
  volume  numeric,
  primary key (symbol, d)
);

-- One row per symbol whose history has been stored
create table if not exists public.price_history_symbols (
  symbol         text primary key,
  backfilled_at  timestamptz not null default now(),  -- full history fetched
  checked_at     timestamptz not null default now(),  -- last top-up attempt
  first_date     date,
  last_date      date                                  -- newest stored trading day
);

alter table public.price_history         enable row level security;
alter table public.price_history_symbols enable row level security;

-- Check after running:
--   select count(*) from price_history;
--   select * from price_history_symbols order by backfilled_at desc;
