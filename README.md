# Controle de Contas — Angular

App de controle financeiro pessoal em Angular 17 (standalone components),
com login e dados no Supabase (Postgres + Row Level Security: cada usuário
só vê e altera os próprios dados).

Funcionalidades:

- Lançamento de gastos no Pix, no cartão (com parcelas) e contas do mês
  (água, luz, investimentos e outras, com repetição mensal)
- Faturas por cartão com dia de fechamento e de vencimento
- Carteira com saldo inicial, salário, outras entradas e extrato
- Resumo do mês com alerta de despesas em relação ao salário
- Exportação do resumo em CSV (padrão do Excel em português)

## Como rodar

```bash
npm install
npm start
```

Depois abra http://localhost:4200

## Testes e build

```bash
npm test        # testes das regras financeiras (Vitest)
npm run build   # build de produção em dist/controle-financeiro
```

## Configuração do Supabase

1. Crie um projeto no Supabase e copie a URL e a chave pública
   (publishable/anon) para `src/environments/environment.ts`.
   Essa chave é pública por design; a proteção dos dados vem das
   políticas de Row Level Security criadas pelos scripts abaixo.
2. No SQL Editor do Supabase, rode os scripts nesta ordem:
   - `supabase-schema.sql` — tabelas iniciais (cartões, lançamentos…)
   - `supabase-carteira.sql` — carteira, salário, pagamentos e contas do mês
   - `supabase-melhorias.sql` — `group_id` das parcelas, `card_id`,
     índices e restrições de integridade
3. Em Authentication, habilite o login por e-mail/senha. Se a confirmação
   de e-mail estiver ativa, novos usuários confirmam pelo link recebido.
   Para a recuperação de senha funcionar, cadastre a URL do app
   (produção e `http://localhost:4200`) nas Redirect URLs do Supabase Auth.

O app funciona mesmo antes de rodar `supabase-melhorias.sql`: sem as
colunas novas ele grava do jeito antigo e passa a usá-las automaticamente
depois da migração.

## Estrutura

- `src/app/models.ts` — tipos e regras puras (formatação/parsing de moeda,
  meses, fechamento/vencimento de fatura, divisão de parcelas)
- `src/app/services/supabase.service.ts` — cliente Supabase e autenticação
- `src/app/services/data.service.ts` — estado da aplicação (signals),
  cálculos de fatura/saldo/saúde financeira e acesso ao banco
- `src/app/components/` — uma pasta por tela: lançar, resumo, carteira,
  cartões, lançamentos, login e modal de edição
