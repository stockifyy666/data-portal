-- 017: Everything the Portfolio page needs, in one file.
--
--   Tables    portfolios, portfolio_holdings, portfolio_transactions (sales),
--             portfolio_events (buy / split / dividend records),
--             portfolio_cash (demo cash: deposit, withdraw, buy, sell, dividend, edit)
--   View      portfolio_cash_balance
--   Functions one per action on the page, each in a single transaction:
--             pf_deposit, pf_withdraw, pf_buy, pf_sell, pf_split, pf_dividend,
--             pf_edit_holding, pf_delete_holding, pf_delete_sale, pf_delete_split,
--             pf_delete_dividend (+ helpers pf_my_portfolio, pf_cash_balance)
--
-- Safe to run whether or not 016 was run before, and safe to re-run.
-- Row level security: every user can only see and change their own portfolio.
-- The functions run as the calling user (security invoker), so RLS applies to them too.

-- ───────────────────────────── Tables ─────────────────────────────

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
  avg_buy_price  numeric(15, 4) not null default 0,   -- includes buy commission
  updated_at     timestamptz not null default now(),  -- shown as "Added" / buy date
  unique (portfolio_id, symbol)
);

-- Sales (the Sell tab). price = sell price, buy_price = average cost at the time of the sale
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
create index if not exists portfolio_transactions_portfolio_idx
  on public.portfolio_transactions (portfolio_id, transaction_date desc);

-- Buy, split and dividend records (Buy history, Split tab, Dividend tab)
create table if not exists public.portfolio_events (
  id            uuid primary key default gen_random_uuid(),
  portfolio_id  uuid not null references public.portfolios(id) on delete cascade,
  user_id       uuid references public.profiles(id) on delete cascade,
  type          text not null check (type in ('BUY', 'SPLIT', 'DIVIDEND')),
  symbol        text not null,
  event_date    timestamptz not null default now(),
  external      boolean not null default false,   -- split / dividend on a stock you don't hold
  -- BUY
  quantity      numeric(15, 4),
  price         numeric(15, 4),
  commission    numeric(15, 4),
  opening       boolean not null default false,
  -- SPLIT
  ratio_old     numeric(10, 4),
  ratio_new     numeric(10, 4),
  qty_before    numeric(15, 4),
  qty_after     numeric(15, 4),
  avg_before    numeric(15, 4),
  avg_after     numeric(15, 4),
  -- DIVIDEND
  per_share     numeric(15, 4),
  shares        numeric(15, 4),
  tax_pct       numeric(6, 2),
  gross         numeric(18, 4),
  net           numeric(18, 4),
  created_at    timestamptz not null default now()
);
create index if not exists portfolio_events_portfolio_idx
  on public.portfolio_events (portfolio_id, type, event_date desc);

-- Demo cash account. amount is signed: + money in, - money out. Balance = sum(amount).
create table if not exists public.portfolio_cash (
  id            uuid primary key default gen_random_uuid(),
  portfolio_id  uuid not null references public.portfolios(id) on delete cascade,
  user_id       uuid references public.profiles(id) on delete cascade,
  type          text not null check (type in ('DEPOSIT', 'WITHDRAW', 'BUY', 'SELL', 'DIVIDEND', 'EDIT')),
  amount        numeric(18, 4) not null,
  symbol        text,
  ref_id        uuid,            -- the sale (portfolio_transactions) or event (portfolio_events) this came from
  entry_date    timestamptz not null default now(),
  created_at    timestamptz not null default now(),
  constraint portfolio_cash_sign check (
    (type in ('DEPOSIT', 'SELL', 'DIVIDEND') and amount > 0) or
    (type in ('WITHDRAW', 'BUY') and amount < 0) or
    (type = 'EDIT')
  )
);
create index if not exists portfolio_cash_portfolio_idx on public.portfolio_cash (portfolio_id, created_at desc);
create index if not exists portfolio_cash_ref_idx on public.portfolio_cash (ref_id);

-- ───────────────────────────── Security ─────────────────────────────

alter table public.portfolios             enable row level security;
alter table public.portfolio_holdings     enable row level security;
alter table public.portfolio_transactions enable row level security;
alter table public.portfolio_events       enable row level security;
alter table public.portfolio_cash         enable row level security;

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

drop policy if exists "events: own" on public.portfolio_events;
create policy "events: own" on public.portfolio_events for all
  using (exists (select 1 from public.portfolios p where p.id = portfolio_id and p.user_id = auth.uid()))
  with check (exists (select 1 from public.portfolios p where p.id = portfolio_id and p.user_id = auth.uid()));

drop policy if exists "cash: own" on public.portfolio_cash;
create policy "cash: own" on public.portfolio_cash for all
  using (exists (select 1 from public.portfolios p where p.id = portfolio_id and p.user_id = auth.uid()))
  with check (exists (select 1 from public.portfolios p where p.id = portfolio_id and p.user_id = auth.uid()));

grant select, insert, update, delete on
  public.portfolios, public.portfolio_holdings, public.portfolio_transactions,
  public.portfolio_events, public.portfolio_cash
  to authenticated;

-- Cash balance per portfolio (runs with the caller's RLS)
create or replace view public.portfolio_cash_balance with (security_invoker = true) as
  select p.id as portfolio_id, p.user_id, coalesce(sum(c.amount), 0)::numeric(18, 4) as balance
  from public.portfolios p
  left join public.portfolio_cash c on c.portfolio_id = p.id
  group by p.id, p.user_id;
grant select on public.portfolio_cash_balance to authenticated;

-- ───────────────────────────── Helpers ─────────────────────────────

-- The caller's portfolio (created on first use), locked for the rest of the transaction
-- so two actions at once can't both spend the same cash.
create or replace function public.pf_my_portfolio()
returns uuid language plpgsql security invoker set search_path = public as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select id into v_id from portfolios where user_id = auth.uid() order by created_at limit 1 for update;
  if v_id is null then
    insert into portfolios (user_id, name) values (auth.uid(), 'My Portfolio') returning id into v_id;
  end if;
  return v_id;
end $$;

create or replace function public.pf_cash_balance(p_portfolio uuid)
returns numeric language sql stable security invoker set search_path = public as $$
  select coalesce(sum(amount), 0) from portfolio_cash where portfolio_id = p_portfolio
$$;

-- ───────────────────────────── Cash ─────────────────────────────

-- Deposit demo cash. Returns the new balance.
create or replace function public.pf_deposit(p_amount numeric)
returns numeric language plpgsql security invoker set search_path = public as $$
declare v_pf uuid := pf_my_portfolio();
begin
  if p_amount is null or p_amount <= 0 then raise exception 'Enter an amount above zero'; end if;
  insert into portfolio_cash (portfolio_id, user_id, type, amount) values (v_pf, auth.uid(), 'DEPOSIT', p_amount);
  return pf_cash_balance(v_pf);
end $$;

-- Withdraw demo cash (up to the balance). Returns the new balance.
create or replace function public.pf_withdraw(p_amount numeric)
returns numeric language plpgsql security invoker set search_path = public as $$
declare v_pf uuid := pf_my_portfolio(); v_have numeric;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'Enter an amount above zero'; end if;
  v_have := pf_cash_balance(v_pf);
  if p_amount > v_have then raise exception 'You can withdraw up to Rs %', round(v_have, 2); end if;
  insert into portfolio_cash (portfolio_id, user_id, type, amount) values (v_pf, auth.uid(), 'WITHDRAW', -p_amount);
  return pf_cash_balance(v_pf);
end $$;

-- ───────────────────────────── Buy / Sell ─────────────────────────────

-- Buy: takes qty*price + commission from cash, adds to (or tops up) the holding,
-- and keeps a BUY record. Returns the holding id.
create or replace function public.pf_buy(p_symbol text, p_qty numeric, p_price numeric, p_commission numeric default 0, p_date timestamptz default now())
returns uuid language plpgsql security invoker set search_path = public as $$
declare
  v_pf uuid := pf_my_portfolio();
  v_comm numeric := coalesce(p_commission, 0);
  v_total numeric; v_have numeric; v_eff numeric; v_holding uuid; v_event uuid;
begin
  if p_symbol is null or btrim(p_symbol) = '' then raise exception 'Choose a stock'; end if;
  if p_qty is null or p_qty <= 0 then raise exception 'Enter a valid quantity'; end if;
  if p_price is null or p_price <= 0 then raise exception 'Enter a valid buy price'; end if;
  if v_comm < 0 then raise exception 'Enter a valid commission'; end if;

  v_total := p_qty * p_price + v_comm;
  v_have  := pf_cash_balance(v_pf);
  if v_total > v_have then
    raise exception 'Not enough cash: this costs Rs % and you have Rs %', round(v_total, 2), round(v_have, 2);
  end if;
  v_eff := v_total / p_qty;   -- average price including commission

  insert into portfolio_holdings as h (portfolio_id, symbol, quantity, avg_buy_price, updated_at)
  values (v_pf, upper(p_symbol), p_qty, v_eff, p_date)
  on conflict (portfolio_id, symbol) do update
    set avg_buy_price = (h.quantity * h.avg_buy_price + excluded.quantity * excluded.avg_buy_price) / (h.quantity + excluded.quantity),
        quantity      = h.quantity + excluded.quantity,
        updated_at    = excluded.updated_at
  returning id into v_holding;

  insert into portfolio_events (portfolio_id, user_id, type, symbol, event_date, quantity, price, commission)
  values (v_pf, auth.uid(), 'BUY', upper(p_symbol), p_date, p_qty, p_price, v_comm)
  returning id into v_event;

  insert into portfolio_cash (portfolio_id, user_id, type, amount, symbol, ref_id, entry_date)
  values (v_pf, auth.uid(), 'BUY', -v_total, upper(p_symbol), v_event, p_date);

  return v_holding;
end $$;

-- Sell: records the sale, pays qty*price - commission into cash, reduces the holding
-- (removes it when nothing is left). Returns the sale id.
create or replace function public.pf_sell(p_holding_id uuid, p_qty numeric, p_price numeric, p_commission numeric default 0, p_date timestamptz default now())
returns uuid language plpgsql security invoker set search_path = public as $$
declare
  v_pf uuid := pf_my_portfolio();
  v_comm numeric := coalesce(p_commission, 0);
  h portfolio_holdings%rowtype; v_tx uuid;
begin
  select * into h from portfolio_holdings where id = p_holding_id and portfolio_id = v_pf for update;
  if not found then raise exception 'Holding not found'; end if;
  if p_qty is null or p_qty <= 0 then raise exception 'Enter a valid quantity'; end if;
  if p_qty > h.quantity then raise exception 'You hold % shares', h.quantity; end if;
  if p_price is null or p_price <= 0 then raise exception 'Enter a valid sell price'; end if;
  if v_comm < 0 then raise exception 'Enter a valid commission'; end if;

  insert into portfolio_transactions (portfolio_id, user_id, symbol, type, quantity, price, buy_price, commission, total_value, transaction_date)
  values (v_pf, auth.uid(), h.symbol, 'SELL', p_qty, p_price, h.avg_buy_price, v_comm, p_qty * p_price, p_date)
  returning id into v_tx;

  if p_qty * p_price - v_comm > 0 then
    insert into portfolio_cash (portfolio_id, user_id, type, amount, symbol, ref_id, entry_date)
    values (v_pf, auth.uid(), 'SELL', p_qty * p_price - v_comm, h.symbol, v_tx, p_date);
  end if;

  if h.quantity - p_qty > 0 then
    update portfolio_holdings set quantity = h.quantity - p_qty, updated_at = now() where id = h.id;
  else
    delete from portfolio_holdings where id = h.id;
  end if;

  return v_tx;
end $$;

-- ───────────────────────────── Split / Dividend ─────────────────────────────

-- Split old:new (e.g. 1:2). Applied to your holding if you hold the stock (more shares,
-- lower average, same total cost); otherwise only recorded. Returns the event id.
create or replace function public.pf_split(p_symbol text, p_ratio_old numeric, p_ratio_new numeric, p_shares_held numeric default null, p_date timestamptz default now())
returns uuid language plpgsql security invoker set search_path = public as $$
declare
  v_pf uuid := pf_my_portfolio();
  v_f numeric; h portfolio_holdings%rowtype; v_before numeric; v_event uuid;
begin
  if p_ratio_old is null or p_ratio_old <= 0 or p_ratio_new is null or p_ratio_new <= 0 then
    raise exception 'Enter a valid split ratio';
  end if;
  v_f := p_ratio_new / p_ratio_old;
  select * into h from portfolio_holdings where portfolio_id = v_pf and symbol = upper(p_symbol) for update;

  if found then
    v_before := h.quantity;
    update portfolio_holdings
      set quantity = round(h.quantity * v_f, 4), avg_buy_price = h.avg_buy_price / v_f, updated_at = p_date
      where id = h.id;
  else
    v_before := p_shares_held;
  end if;

  insert into portfolio_events (portfolio_id, user_id, type, symbol, event_date, external,
                                ratio_old, ratio_new, qty_before, qty_after, avg_before, avg_after)
  values (v_pf, auth.uid(), 'SPLIT', upper(p_symbol), p_date, h.id is null,
          p_ratio_old, p_ratio_new, v_before, round(v_before * v_f, 4),
          h.avg_buy_price, h.avg_buy_price / v_f)
  returning id into v_event;

  return v_event;
end $$;

-- Dividend: recorded always; the net (after tax) is paid into cash only if you hold the stock.
-- Returns the event id.
create or replace function public.pf_dividend(p_symbol text, p_per_share numeric, p_shares numeric, p_tax_pct numeric default 0, p_date timestamptz default now())
returns uuid language plpgsql security invoker set search_path = public as $$
declare
  v_pf uuid := pf_my_portfolio();
  v_tax numeric := coalesce(p_tax_pct, 0);
  v_gross numeric; v_net numeric; v_held boolean; v_event uuid;
begin
  if p_per_share is null or p_per_share <= 0 then raise exception 'Enter a valid dividend per share'; end if;
  if p_shares is null or p_shares <= 0 then raise exception 'Enter a valid number of shares'; end if;
  if v_tax < 0 or v_tax > 100 then raise exception 'Tax must be between 0 and 100%%'; end if;

  v_gross := p_per_share * p_shares;
  v_net   := v_gross * (1 - v_tax / 100);
  v_held  := exists (select 1 from portfolio_holdings where portfolio_id = v_pf and symbol = upper(p_symbol));

  insert into portfolio_events (portfolio_id, user_id, type, symbol, event_date, external, per_share, shares, tax_pct, gross, net)
  values (v_pf, auth.uid(), 'DIVIDEND', upper(p_symbol), p_date, not v_held, p_per_share, p_shares, v_tax, v_gross, v_net)
  returning id into v_event;

  if v_held and v_net > 0 then
    insert into portfolio_cash (portfolio_id, user_id, type, amount, symbol, ref_id, entry_date)
    values (v_pf, auth.uid(), 'DIVIDEND', v_net, upper(p_symbol), v_event, p_date);
  end if;

  return v_event;
end $$;

-- ───────────────────────────── Edit / Delete ─────────────────────────────

-- Edit a holding's quantity, average price or date. If the stock was bought with cash,
-- the cost difference is taken from (or returned to) cash as an EDIT line.
create or replace function public.pf_edit_holding(p_holding_id uuid, p_qty numeric, p_avg_price numeric, p_date timestamptz default now())
returns void language plpgsql security invoker set search_path = public as $$
declare
  v_pf uuid := pf_my_portfolio();
  h portfolio_holdings%rowtype; v_diff numeric; v_have numeric;
begin
  select * into h from portfolio_holdings where id = p_holding_id and portfolio_id = v_pf for update;
  if not found then raise exception 'Holding not found'; end if;
  if p_qty is null or p_qty <= 0 then raise exception 'Enter a valid quantity'; end if;
  if p_avg_price is null or p_avg_price <= 0 then raise exception 'Enter a valid average price'; end if;

  v_diff := p_qty * p_avg_price - h.quantity * h.avg_buy_price;   -- + costs more, - costs less
  if abs(v_diff) >= 0.01 and exists (
    select 1 from portfolio_cash where portfolio_id = v_pf and type = 'BUY' and symbol = h.symbol
  ) then
    v_have := pf_cash_balance(v_pf);
    if v_diff > v_have then
      raise exception 'This edit costs Rs % more and you have Rs % in cash', round(v_diff, 2), round(v_have, 2);
    end if;
    insert into portfolio_cash (portfolio_id, user_id, type, amount, symbol)
    values (v_pf, auth.uid(), 'EDIT', -v_diff, h.symbol);
  end if;

  update portfolio_holdings set quantity = p_qty, avg_buy_price = p_avg_price, updated_at = p_date where id = h.id;
end $$;

-- Remove a holding (record only; cash is not changed. Selling is how cash comes back).
create or replace function public.pf_delete_holding(p_holding_id uuid)
returns void language plpgsql security invoker set search_path = public as $$
declare v_pf uuid := pf_my_portfolio();
begin
  delete from portfolio_holdings where id = p_holding_id and portfolio_id = v_pf;
  if not found then raise exception 'Holding not found'; end if;
end $$;

-- Delete a sale = undo it: shares go back into holdings, the sale's cash is taken back.
-- Blocked if that cash has already been spent.
create or replace function public.pf_delete_sale(p_tx_id uuid)
returns void language plpgsql security invoker set search_path = public as $$
declare
  v_pf uuid := pf_my_portfolio();
  t portfolio_transactions%rowtype; c portfolio_cash%rowtype; v_have numeric;
begin
  select * into t from portfolio_transactions where id = p_tx_id and portfolio_id = v_pf and type = 'SELL' for update;
  if not found then raise exception 'Sale not found'; end if;

  select * into c from portfolio_cash where ref_id = t.id and portfolio_id = v_pf and type = 'SELL' limit 1;
  if found then
    v_have := pf_cash_balance(v_pf);
    if c.amount > v_have then
      raise exception 'This sale paid Rs % into cash but you have Rs % left. Deposit more to undo it', round(c.amount, 2), round(v_have, 2);
    end if;
    delete from portfolio_cash where id = c.id;
  end if;

  insert into portfolio_holdings as h (portfolio_id, symbol, quantity, avg_buy_price, updated_at)
  values (v_pf, t.symbol, t.quantity, coalesce(t.buy_price, t.price), t.transaction_date)
  on conflict (portfolio_id, symbol) do update
    set avg_buy_price = (h.quantity * h.avg_buy_price + excluded.quantity * excluded.avg_buy_price) / (h.quantity + excluded.quantity),
        quantity      = h.quantity + excluded.quantity;

  delete from portfolio_transactions where id = t.id;
end $$;

-- Delete a split = undo it on your holding (if you still hold the stock), then drop the record.
create or replace function public.pf_delete_split(p_event_id uuid)
returns void language plpgsql security invoker set search_path = public as $$
declare
  v_pf uuid := pf_my_portfolio();
  e portfolio_events%rowtype; v_f numeric;
begin
  select * into e from portfolio_events where id = p_event_id and portfolio_id = v_pf and type = 'SPLIT' for update;
  if not found then raise exception 'Split not found'; end if;
  v_f := e.ratio_new / e.ratio_old;
  if not e.external and v_f > 0 then
    update portfolio_holdings
      set quantity = round(quantity / v_f, 4), avg_buy_price = avg_buy_price * v_f
      where portfolio_id = v_pf and symbol = e.symbol;
  end if;
  delete from portfolio_events where id = e.id;
end $$;

-- Delete a dividend: drop the record and take its cash back (blocked if already spent).
create or replace function public.pf_delete_dividend(p_event_id uuid)
returns void language plpgsql security invoker set search_path = public as $$
declare
  v_pf uuid := pf_my_portfolio();
  e portfolio_events%rowtype; c portfolio_cash%rowtype; v_have numeric;
begin
  select * into e from portfolio_events where id = p_event_id and portfolio_id = v_pf and type = 'DIVIDEND' for update;
  if not found then raise exception 'Dividend not found'; end if;

  select * into c from portfolio_cash where ref_id = e.id and portfolio_id = v_pf and type = 'DIVIDEND' limit 1;
  if found then
    v_have := pf_cash_balance(v_pf);
    if c.amount > v_have then
      raise exception 'This dividend paid Rs % into cash but you have Rs % left. Deposit more to delete it', round(c.amount, 2), round(v_have, 2);
    end if;
    delete from portfolio_cash where id = c.id;
  end if;

  delete from portfolio_events where id = e.id;
end $$;

-- ───────────────────────────── Permissions ─────────────────────────────

revoke all on function
  public.pf_my_portfolio(), public.pf_cash_balance(uuid),
  public.pf_deposit(numeric), public.pf_withdraw(numeric),
  public.pf_buy(text, numeric, numeric, numeric, timestamptz),
  public.pf_sell(uuid, numeric, numeric, numeric, timestamptz),
  public.pf_split(text, numeric, numeric, numeric, timestamptz),
  public.pf_dividend(text, numeric, numeric, numeric, timestamptz),
  public.pf_edit_holding(uuid, numeric, numeric, timestamptz),
  public.pf_delete_holding(uuid), public.pf_delete_sale(uuid),
  public.pf_delete_split(uuid), public.pf_delete_dividend(uuid)
  from public, anon;

grant execute on function
  public.pf_my_portfolio(), public.pf_cash_balance(uuid),
  public.pf_deposit(numeric), public.pf_withdraw(numeric),
  public.pf_buy(text, numeric, numeric, numeric, timestamptz),
  public.pf_sell(uuid, numeric, numeric, numeric, timestamptz),
  public.pf_split(text, numeric, numeric, numeric, timestamptz),
  public.pf_dividend(text, numeric, numeric, numeric, timestamptz),
  public.pf_edit_holding(uuid, numeric, numeric, timestamptz),
  public.pf_delete_holding(uuid), public.pf_delete_sale(uuid),
  public.pf_delete_split(uuid), public.pf_delete_dividend(uuid)
  to authenticated;

notify pgrst, 'reload schema';
