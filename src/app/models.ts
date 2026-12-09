export interface Categoria {
  name: string;
  budget: number;
}

export interface Cartao {
  id?: string;
  name: string;
  limit: number;
  dueDay: number | null; // dia de vencimento da fatura
  closingDay: number | null; // dia em que a fatura fecha
}

export interface Transacao {
  id: string;
  groupId?: string | null; // agrupa as parcelas de uma mesma compra
  cardId?: string | null; // referência estável ao cartão (o nome fica para exibição/histórico)
  desc: string;
  amount: number;
  category: string;
  card: string;
  installments: number;
  date: string; // ISO yyyy-mm-dd
  createdAt: number;
}

export type TipoEntrada = 'salario' | 'entrada' | 'saldo_inicial';

// Dinheiro que entra na carteira (salário, outras entradas e o saldo inicial).
export interface Entrada {
  id: string;
  desc: string;
  amount: number;
  date: string;
  kind: TipoEntrada;
}

// Fatura de cartão marcada como paga. month = mês de vencimento (yyyy-mm).
export interface Pagamento {
  id: string;
  cardId?: string | null;
  card: string;
  month: string;
  amount: number;
  paidAt: string;
}

export type CategoriaConta = 'agua' | 'luz' | 'investimentos' | 'outras';

export const CONTA = 'Conta do mês';

export const CATEGORIAS_CONTA: { id: CategoriaConta; label: string }[] = [
  { id: 'agua', label: 'Água' },
  { id: 'luz', label: 'Luz' },
  { id: 'investimentos', label: 'Investimentos' },
  { id: 'outras', label: 'Outra' },
];

export function labelConta(id: CategoriaConta): string {
  return CATEGORIAS_CONTA.find((c) => c.id === id)?.label ?? 'Outra';
}

// Despesa fixa paga no fim do mês junto com as faturas (água, luz, investimentos...).
export interface Despesa {
  id: string;
  desc: string;
  amount: number;
  category: CategoriaConta;
  month: string; // yyyy-mm
  paidAt: string | null;
}

export interface Ajustes {
  warnPct: number;
  alertPct: number;
}

export type TabId = 'lancar' | 'resumo' | 'carteira' | 'categorias' | 'lancamentos';

export const PIX = 'Pix';

export const CAT_COLORS = [
  '#A5332A', '#3B6B57', '#B4791E', '#3D5A80',
  '#7A4B6E', '#556B2F', '#8A5A2B', '#4B4640',
];

export function colorFor(name: string, list: { name: string }[]): string {
  const i = Math.max(0, list.findIndex((c) => c.name === name));
  return CAT_COLORS[i % CAT_COLORS.length];
}

// Aceita os formatos que o usuário digita no Brasil: "1.234,56", "1234,56",
// "1234.56", "1.234" (milhar) e "R$ 1.234,56". Entrada inválida/vazia vira 0,
// e as validações de valor > 0 das telas cuidam de barrar o salvamento.
export function parseBRL(value: string | number | null | undefined): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const raw = String(value ?? '').trim().replace(/R\$/gi, '').replace(/\s+/g, '');
  if (!raw) return 0;
  const sign = raw.startsWith('-') ? -1 : 1;
  const body = raw.replace(/^[+-]/, '');
  let normalized: string;
  if (body.includes(',')) {
    if ((body.match(/,/g) ?? []).length !== 1) return 0;
    normalized = body.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(body)) {
    normalized = body.replace(/\./g, '');
  } else {
    normalized = body;
  }
  if (!/^\d+(\.\d+)?$/.test(normalized)) return 0;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? sign * parsed : 0;
}

export function fmtBRL(n: number): string {
  return (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

// Data de hoje no horário local (toISOString usaria UTC e viraria o dia às 21h no Brasil).
export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// ---- meses no formato yyyy-mm ----
export function currentMonth(): string {
  return todayISO().slice(0, 7);
}

export function addMonthKey(key: string, n: number): string {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function monthLabel(key: string): string {
  return new Date(key + '-01T00:00:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
}

// Fatura (pelo mês em que fecha) em que cai uma compra. Sem dia de fechamento, vale o mês da compra.
export function closingMonthOf(closingDay: number | null, iso: string): string {
  const month = iso.slice(0, 7);
  if (!closingDay) return month;
  return Number(iso.slice(8, 10)) > closingDay ? addMonthKey(month, 1) : month;
}

// Mês em que a fatura vence. Se o vencimento é antes ou no dia do fechamento, vence no mês seguinte.
export function dueMonthOf(card: { closingDay: number | null; dueDay: number | null } | undefined, iso: string): string {
  const closing = closingMonthOf(card?.closingDay ?? null, iso);
  if (card?.closingDay && card.dueDay && card.dueDay <= card.closingDay) return addMonthKey(closing, 1);
  return closing;
}
// Soma meses a uma data yyyy-mm-dd. Se o dia não existir no mês (ex: 31/02), usa o último dia.
export function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m + months, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, lastDay))).toISOString().slice(0, 10);
}

// Divide o total em parcelas; os centavos que sobram vão para a primeira.
export function splitAmount(total: number, parts: number): number[] {
  const cents = Math.round(total * 100);
  const base = Math.floor(cents / parts);
  return Array.from({ length: parts }, (_, i) => (i === 0 ? cents - base * (parts - 1) : base) / 100);
}

// Erro típico do PostgREST quando uma coluna da migração
// supabase-melhorias.sql ainda não existe no banco.
export function isMissingColumnError(error: unknown): boolean {
  const e = error as { code?: string; message?: string } | null;
  const msg = e?.message ?? '';
  return e?.code === 'PGRST204' || (/group_id|card_id/.test(msg) && /column|schema cache/i.test(msg));
}
