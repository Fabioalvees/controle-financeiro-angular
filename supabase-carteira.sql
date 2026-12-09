-- Carteira, salário, fechamento de fatura, pagamento de faturas e contas do mês
-- Cole tudo no SQL Editor do Supabase e clique em "Run".
-- Pode rodar mais de uma vez. Nada do que já existe é apagado.

-- Dia de fechamento e de vencimento dos cartões
alter table cards add column if not exists due_day int;
alter table cards add column if not exists closing_day int;

-- Entradas na carteira: salário, outras entradas e o saldo inicial
create table if not exists wallet_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  description text not null,
  amount numeric not null,
  entry_date date not null,
  kind text not null default 'entrada' check (kind in ('salario', 'entrada', 'saldo_inicial')),
  created_at timestamptz not null default now()
);

-- Faturas marcadas como pagas (month = mês de vencimento, no formato yyyy-mm)
create table if not exists invoice_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  card text not null,
  month text not null,
  amount numeric not null,
  paid_at date not null,
  created_at timestamptz not null default now(),
  unique (user_id, card, month)
);

-- Limites do alerta de fatura alta
create table if not exists settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  warn_pct int not null default 60,
  alert_pct int not null default 80
);

alter table wallet_entries enable row level security;
alter table invoice_payments enable row level security;
alter table settings enable row level security;

drop policy if exists "wallet_entries: owner only" on wallet_entries;
create policy "wallet_entries: owner only" on wallet_entries
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "invoice_payments: owner only" on invoice_payments;
create policy "invoice_payments: owner only" on invoice_payments
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "settings: owner only" on settings;
create policy "settings: owner only" on settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Contas do mês: água, luz, investimentos... pagas no fim do mês junto com as faturas
create table if not exists monthly_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  description text not null,
  amount numeric not null,
  category text not null default 'outras' check (category in ('agua', 'luz', 'investimentos', 'outras')),
  month text not null,
  paid_at date,
  created_at timestamptz not null default now()
);

alter table monthly_expenses enable row level security;

drop policy if exists "monthly_expenses: owner only" on monthly_expenses;
create policy "monthly_expenses: owner only" on monthly_expenses
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
