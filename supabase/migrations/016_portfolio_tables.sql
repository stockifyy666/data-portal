-- 016: Recreate portfolio tables (dropped in 008) for the Portfolio page.
-- Matches what app/api/portfolio and app/api/portfolio/history read/write.
-- Safe to re-run.

create table if not exists public.portfolios (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  name        text not null,
  currency    text not null default 'PKR',
  created_at  timestamptz not null default now()
);
create index if not exists portfolios_user_idx on public.portfolios (user_id);

create table if not exists public.portfolio_holdings (
  id             uuid primary key default gen_random_uuid(),
  portfolio_id   uuid not null references public.portfolios(id) on delete cascade,
  symbol         text not null,
  quantity       numeric(15, 4) not null default 0,
  avg_buy_price  numeric(15, 4) not null default 0,
  updated_at     timestamptz not null default now(),
  unique (portfolio_id, symbol)
);

create table if not exists public.portfolio_transactions (
  id               uuid primary key default gen_random_uuid(),
  portfolio_id     uuid not null references public.portfolios(id) on delete cascade,
  user_id          uuid references public.profiles(id) on delete cascade,
  symbol           text not null,
  type             text not null check (type in ('BUY', 'SELL')),
  quantity         numeric(15, 4) not null,
  price            numeric(15, 4) not null,
  buy_price        numeric(15, 4),
  commission       numeric(15, 4) default 0,
  total_value      numeric(15, 4) not null,
  transaction_date timestamptz not null default now(),
  notes            text,
  created_at       timestamptz not null default now()
);
create index if not exists portfolio_transactions_user_idx
  on public.portfolio_transactions (user_id, transaction_date desc);

-- Row level security: each user sees only their own portfolio data
alter table public.portfolios             enable row level security;
alter table public.portfolio_holdings     enable row level security;
alter table public.portfolio_transactions enable row level security;

drop policy if exists "portfolios: own" on public.portfolios;
create policy "portfolios: own" on public.portfolios for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "holdings: own" on public.portfolio_holdings;
create policy "holdings: own" on public.portfolio_holdings for all
  using (exists (select 1 from public.portfolios p where p.id = portfolio_id and p.user_id = auth.uid()))
  with check (exists (select 1 from public.portfolios p where p.id = portfolio_id and p.user_id = auth.uid()));

drop policy if exists "transactions: own" on public.portfolio_transactions;
create policy "transactions: own" on public.portfolio_transactions for all
  using (exists (select 1 from public.portfolios p where p.id = portfolio_id and p.user_id = auth.uid()))
  with check (exists (select 1 from public.portfolios p where p.id = portfolio_id and p.user_id = auth.uid()));

grant select, insert, update, delete on public.portfolios, public.portfolio_holdings, public.portfolio_transactions to authenticated;

notify pgrst, 'reload schema';
