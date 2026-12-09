-- Controle de Contas — melhorias de integridade
-- Cole isso no SQL Editor do Supabase e clique em "Run".
-- Pode rodar mais de uma vez. Nada do que já existe é apagado.
--
-- O app continua funcionando antes desta migração: ele tenta gravar as
-- colunas novas e, se elas ainda não existirem, grava do jeito antigo.
-- Depois de rodar, as parcelas de uma mesma compra passam a compartilhar
-- um group_id e os lançamentos/pagamentos passam a referenciar o cartão
-- pelo id (card_id), não só pelo nome.

-- Parcelas da mesma compra + referência estável ao cartão
alter table transactions add column if not exists group_id uuid;
alter table transactions add column if not exists card_id uuid references cards(id) on delete set null;
alter table invoice_payments add column if not exists card_id uuid references cards(id) on delete set null;

-- Preenche card_id dos registros antigos casando pelo nome do cartão
update transactions t
set card_id = c.id
from cards c
where t.card_id is null
  and c.user_id = t.user_id
  and lower(c.name) = lower(t.card);

update invoice_payments p
set card_id = c.id
from cards c
where p.card_id is null
  and c.user_id = p.user_id
  and lower(c.name) = lower(p.card);

-- Índices para as consultas que o app faz
create index if not exists transactions_user_date_idx on transactions (user_id, tx_date desc);
create index if not exists transactions_group_idx on transactions (group_id) where group_id is not null;
create index if not exists transactions_card_idx on transactions (card_id) where card_id is not null;
create index if not exists wallet_entries_user_date_idx on wallet_entries (user_id, entry_date desc);
create index if not exists monthly_expenses_user_month_idx on monthly_expenses (user_id, month);
create index if not exists invoice_payments_user_month_idx on invoice_payments (user_id, month);

-- Um cartão com o mesmo nome por usuário (ignorando maiúsculas).
-- Se já existirem duplicados, esta linha falha: apague/renomeie os
-- duplicados e rode o arquivo de novo.
create unique index if not exists cards_user_name_unique_idx on cards (user_id, lower(name));

-- Restrições de sanidade. NOT VALID = vale para registros novos sem
-- travar a migração por causa de algum registro antigo fora do padrão.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'transactions_amount_positive') then
    alter table transactions add constraint transactions_amount_positive check (amount > 0) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'transactions_installments_range') then
    alter table transactions add constraint transactions_installments_range check (installments between 1 and 48) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'cards_limit_non_negative') then
    alter table cards add constraint cards_limit_non_negative check (card_limit >= 0) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'cards_due_day_range') then
    alter table cards add constraint cards_due_day_range check (due_day is null or due_day between 1 and 31) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'cards_closing_day_range') then
    alter table cards add constraint cards_closing_day_range check (closing_day is null or closing_day between 1 and 31) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'monthly_expenses_amount_positive') then
    alter table monthly_expenses add constraint monthly_expenses_amount_positive check (amount > 0) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'monthly_expenses_month_format') then
    alter table monthly_expenses add constraint monthly_expenses_month_format check (month ~ '^\d{4}-(0[1-9]|1[0-2])$') not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'invoice_payments_amount_non_negative') then
    alter table invoice_payments add constraint invoice_payments_amount_non_negative check (amount >= 0) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'invoice_payments_month_format') then
    alter table invoice_payments add constraint invoice_payments_month_format check (month ~ '^\d{4}-(0[1-9]|1[0-2])$') not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'settings_pct_range') then
    alter table settings add constraint settings_pct_range check (warn_pct between 1 and 99 and alert_pct between 2 and 100 and warn_pct < alert_pct) not valid;
  end if;
end $$;
