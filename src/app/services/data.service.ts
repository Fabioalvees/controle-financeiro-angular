import { Injectable, computed, effect, signal } from '@angular/core';
import { SupabaseService } from './supabase.service';
import {
  Ajustes, Cartao, CategoriaConta, Categoria, Despesa, Entrada, Pagamento, TipoEntrada, Transacao, PIX,
  addMonthKey, addMonths, currentMonth, dueMonthOf, isMissingColumnError, splitAmount, todayISO, uid,
} from '../models';

// Linhas como vêm do Supabase. group_id/card_id só existem depois de rodar
// supabase-melhorias.sql; por isso são opcionais e o app funciona sem eles.
interface TxRow {
  id: string; group_id?: string | null; card_id?: string | null;
  description: string; amount: number | string; category: string; card: string;
  installments: number; tx_date: string; created_at: string;
}
interface CategoryRow { id: string; name: string; budget: number | string }
interface CardRow {
  id: string; name: string; card_limit: number | string;
  due_day: number | null; closing_day: number | null;
}
interface EntryRow {
  id: string; description: string; amount: number | string; entry_date: string; kind: TipoEntrada;
}
interface ExpenseRow {
  id: string; description: string; amount: number | string;
  category: CategoriaConta; month: string; paid_at: string | null;
}
interface PaymentRow {
  id: string; card_id?: string | null; card: string; month: string;
  amount: number | string; paid_at: string;
}

function mapTx(row: TxRow): Transacao {
  return {
    id: row.id,
    groupId: row.group_id ?? null,
    cardId: row.card_id ?? null,
    desc: row.description,
    amount: Number(row.amount),
    category: row.category,
    card: row.card,
    installments: row.installments,
    date: row.tx_date,
    createdAt: Date.parse(row.created_at),
  };
}
function mapCategory(row: CategoryRow): Categoria & { id: string } {
  return { id: row.id, name: row.name, budget: Number(row.budget) };
}
function mapCard(row: CardRow): Cartao & { id: string } {
  return {
    id: row.id,
    name: row.name,
    limit: Number(row.card_limit),
    dueDay: row.due_day ?? null,
    closingDay: row.closing_day ?? null,
  };
}
function mapEntry(row: EntryRow): Entrada {
  return {
    id: row.id,
    desc: row.description,
    amount: Number(row.amount),
    date: row.entry_date,
    kind: row.kind,
  };
}
function mapExpense(row: ExpenseRow): Despesa {
  return {
    id: row.id,
    desc: row.description,
    amount: Number(row.amount),
    category: row.category,
    month: row.month,
    paidAt: row.paid_at ?? null,
  };
}
function mapPayment(row: PaymentRow): Pagamento {
  return {
    id: row.id,
    cardId: row.card_id ?? null,
    card: row.card,
    month: row.month,
    amount: Number(row.amount),
    paidAt: row.paid_at,
  };
}

export interface Saude {
  total: number; // cartões + contas do mês
  cards: number; // faturas de cartão que vencem no mês
  bills: number; // contas do mês (água, luz, investimentos...)
  salary: number | null;
  salaryIsReference: boolean; // true = veio de um mês anterior
  pct: number | null;
  level: 'ok' | 'warn' | 'alert' | 'over' | 'nosalary';
}

export interface Movimento {
  key: string;
  date: string;
  label: string;
  amount: number; // positivo entra, negativo sai
  type: 'entrada' | 'pix' | 'fatura' | 'conta';
  entryId?: string;
  future: boolean;
}

@Injectable({ providedIn: 'root' })
export class DataService {
  readonly transactions = signal<(Transacao & { id: string })[]>([]);
  readonly categories = signal<(Categoria & { id: string })[]>([]);
  readonly cards = signal<(Cartao & { id: string })[]>([]);
  readonly entries = signal<Entrada[]>([]);
  readonly payments = signal<Pagamento[]>([]);
  readonly expenses = signal<Despesa[]>([]);
  readonly settings = signal<Ajustes>({ warnPct: 60, alertPct: 80 });
  readonly loading = signal(true);
  // Último erro de sincronização, exibido na tela (antes ia só para o console).
  readonly error = signal<string | null>(null);

  // ---- faturas ----
  // Mês em que a compra será cobrada. Pix não tem fatura.
  dueMonthOfTx(t: Transacao): string | null {
    if (t.card === PIX) return null;
    return dueMonthOf(this.cards().find((c) => c.name === t.card), t.date);
  }

  dueMonthFor(card: string, iso: string): string {
    return dueMonthOf(this.cards().find((c) => c.name === card), iso);
  }

  invoiceItems(card: string, month: string) {
    return this.transactions()
      .filter((t) => t.card === card && this.dueMonthOfTx(t) === month)
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  invoiceTotal(card: string, month: string): number {
    return this.invoiceItems(card, month).reduce((s, t) => s + t.amount, 0);
  }

  // Soma de todas as faturas de cartão que vencem no mês (é o que sai do salário).
  monthInvoicesTotal(month: string): number {
    return this.transactions()
      .filter((t) => this.dueMonthOfTx(t) === month)
      .reduce((s, t) => s + t.amount, 0);
  }

  paymentOf(card: string, month: string): Pagamento | undefined {
    return this.payments().find((p) => p.card === card && p.month === month);
  }

  isPaid(card: string, month: string): boolean {
    return !!this.paymentOf(card, month);
  }

  // Quanto do limite está ocupado: faturas deste mês em diante que ainda não foram pagas.
  openTotal(card: string): number {
    const now = currentMonth();
    return this.transactions()
      .filter((t) => t.card === card)
      .filter((t) => {
        const due = this.dueMonthOfTx(t)!;
        return due >= now && !this.isPaid(card, due);
      })
      .reduce((s, t) => s + t.amount, 0);
  }

  // ---- contas do mês (água, luz, investimentos...) ----
  expensesOf(month: string): Despesa[] {
    return this.expenses().filter((e) => e.month === month);
  }

  billsTotal(month: string, category?: CategoriaConta): number {
    return this.expensesOf(month)
      .filter((e) => !category || e.category === category)
      .reduce((s, e) => s + e.amount, 0);
  }

  // Tudo o que sai do salário no mês: faturas dos cartões + contas.
  monthTotal(month: string): number {
    return this.monthInvoicesTotal(month) + this.billsTotal(month);
  }

  // O que ainda falta pagar no mês (faturas e contas).
  unpaidInvoicesTotal(month: string): number {
    const cards = this.cards()
      .filter((c) => !this.isPaid(c.name, month))
      .reduce((s, c) => s + this.invoiceTotal(c.name, month), 0);
    const bills = this.expensesOf(month).filter((e) => !e.paidAt).reduce((s, e) => s + e.amount, 0);
    return cards + bills;
  }

  // ---- salário e saúde financeira ----
  salaryEntry(month: string): Entrada | undefined {
    return this.entries().find((e) => e.kind === 'salario' && e.date.startsWith(month));
  }

  // Salário do mês; se ainda não foi informado, usa o último salário anterior como referência.
  salaryFor(month: string): { amount: number; reference: boolean } | null {
    const exact = this.salaryEntry(month);
    if (exact) return { amount: exact.amount, reference: false };
    const previous = this.entries()
      .filter((e) => e.kind === 'salario' && e.date.slice(0, 7) < month)
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    return previous ? { amount: previous.amount, reference: true } : null;
  }

  health(month: string): Saude {
    const cards = this.monthInvoicesTotal(month);
    const bills = this.billsTotal(month);
    const total = cards + bills;
    const sal = this.salaryFor(month);
    if (!sal || !(sal.amount > 0)) {
      return { total, cards, bills, salary: null, salaryIsReference: false, pct: null, level: 'nosalary' };
    }
    const pct = (total / sal.amount) * 100;
    const { warnPct, alertPct } = this.settings();
    const level = pct >= 100 ? 'over' : pct >= alertPct ? 'alert' : pct >= warnPct ? 'warn' : 'ok';
    return { total, cards, bills, salary: sal.amount, salaryIsReference: sal.reference, pct, level };
  }

  // ---- carteira ----
  // O saldo vale a partir da data do saldo inicial; antes disso nada é descontado.
  readonly walletStart = computed<string | null>(() => {
    const dates = this.entries().filter((e) => e.kind === 'saldo_inicial').map((e) => e.date).sort();
    return dates.length ? dates[dates.length - 1] : null;
  });

  readonly movements = computed<Movimento[]>(() => {
    const start = this.walletStart();
    if (!start) return [];
    const today = todayISO();
    const list: Movimento[] = [];
    for (const e of this.entries()) {
      if (e.date < start) continue;
      list.push({
        key: 'e' + e.id,
        date: e.date,
        label: e.kind === 'saldo_inicial' ? 'Saldo inicial' : e.desc,
        amount: e.amount,
        type: 'entrada',
        entryId: e.id,
        future: e.date > today,
      });
    }
    for (const t of this.transactions()) {
      if (t.card !== PIX || t.date < start) continue;
      list.push({ key: 't' + t.id, date: t.date, label: `Pix: ${t.desc}`, amount: -t.amount, type: 'pix', future: t.date > today });
    }
    for (const p of this.payments()) {
      if (p.paidAt < start) continue;
      list.push({ key: 'p' + p.id, date: p.paidAt, label: `Fatura ${p.card}`, amount: -p.amount, type: 'fatura', future: p.paidAt > today });
    }
    for (const e of this.expenses()) {
      if (!e.paidAt || e.paidAt < start) continue;
      list.push({ key: 'x' + e.id, date: e.paidAt, label: `Conta: ${e.desc}`, amount: -e.amount, type: 'conta', future: e.paidAt > today });
    }
    return list.sort((a, b) => b.date.localeCompare(a.date));
  });

  // null enquanto o saldo inicial não foi informado.
  readonly saldo = computed<number | null>(() => {
    if (!this.walletStart()) return null;
    return this.movements().filter((m) => !m.future).reduce((s, m) => s + m.amount, 0);
  });

  private get uid(): string {
    return this.supabase.user()!.id;
  }
  private get db() {
    return this.supabase.client;
  }

  constructor(private supabase: SupabaseService) {
    effect(
      () => {
        const user = this.supabase.user();
        if (user) {
          this.loadAll();
        } else {
          this.transactions.set([]);
          this.categories.set([]);
          this.cards.set([]);
          this.entries.set([]);
          this.payments.set([]);
          this.settings.set({ warnPct: 60, alertPct: 80 });
          this.expenses.set([]);
          this.error.set(null);
          this.loading.set(false);
        }
      },
      { allowSignalWrites: true }
    );
  }

  clearError(): void {
    this.error.set(null);
  }

  // Registra o erro para a tela mostrar e devolve false para quem chamou.
  private fail(message: string, error?: unknown): false {
    if (error) console.error(message, error);
    this.error.set(message);
    return false;
  }

  async retryLoad(): Promise<void> {
    if (this.supabase.user()) await this.loadAll();
  }

  private cardIdFor(name: string): string | null {
    if (name === PIX) return null;
    return this.cards().find((c) => c.name === name)?.id ?? null;
  }

  private async loadAll(): Promise<void> {
    this.loading.set(true);
    try {
      const [txRes, catRes, cardRes, entryRes, payRes, setRes, expRes] = await Promise.all([
        this.db.from('transactions').select('*').order('created_at', { ascending: false }),
        this.db.from('categories').select('*').order('created_at', { ascending: true }),
        this.db.from('cards').select('*').order('created_at', { ascending: true }),
        this.db.from('wallet_entries').select('*').order('entry_date', { ascending: false }),
        this.db.from('invoice_payments').select('*'),
        this.db.from('settings').select('*').maybeSingle(),
        this.db.from('monthly_expenses').select('*').order('created_at', { ascending: true }),
      ]);

      // Só substitui o que carregou: uma falha parcial não apaga o resto da tela.
      if (!txRes.error) this.transactions.set((txRes.data ?? []).map((r) => mapTx(r as TxRow)));
      if (!catRes.error) this.categories.set((catRes.data ?? []).map((r) => mapCategory(r as CategoryRow)));
      if (!cardRes.error) this.cards.set((cardRes.data ?? []).map((r) => mapCard(r as CardRow)));
      if (!entryRes.error) this.entries.set((entryRes.data ?? []).map((r) => mapEntry(r as EntryRow)));
      if (!payRes.error) this.payments.set((payRes.data ?? []).map((r) => mapPayment(r as PaymentRow)));
      if (!expRes.error) this.expenses.set((expRes.data ?? []).map((r) => mapExpense(r as ExpenseRow)));
      if (setRes.data) {
        this.settings.set({ warnPct: Number(setRes.data.warn_pct), alertPct: Number(setRes.data.alert_pct) });
      }

      const errors = [txRes, catRes, cardRes, entryRes, payRes, setRes, expRes]
        .map((r) => r.error)
        .filter(Boolean);
      if (errors.length) {
        const walletMissing = entryRes.error || payRes.error || expRes.error;
        this.fail(
          walletMissing
            ? 'Não foi possível carregar todos os dados. Se as tabelas da carteira ainda não existem, rode o arquivo supabase-carteira.sql no Supabase.'
            : 'Não foi possível carregar todos os dados. Verifique sua conexão e tente novamente.',
          errors[0]
        );
      } else {
        this.error.set(null);
      }
    } catch (error) {
      this.fail('Não foi possível carregar seus dados. Verifique sua conexão e tente novamente.', error);
    } finally {
      this.loading.set(false);
    }
  }

  // ---- transactions ----
  // Compra parcelada vira um lançamento por mês. tx.amount é o valor TOTAL da compra.
  // Todas as parcelas compartilham o mesmo group_id (quando a migração já rodou).
  async addTransaction(tx: Omit<Transacao, 'id' | 'createdAt'>): Promise<boolean> {
    const n = tx.card === PIX ? 1 : Math.min(48, Math.max(1, Math.floor(tx.installments) || 1));
    const groupId = n > 1 ? (globalThis.crypto?.randomUUID?.() ?? uid()) : null;
    const cardId = this.cardIdFor(tx.card);
    const baseRows = splitAmount(tx.amount, n).map((amount, i) => ({
      user_id: this.uid,
      description: n > 1 ? `${tx.desc} (${i + 1}/${n})` : tx.desc,
      amount,
      category: tx.category,
      card: tx.card,
      installments: n,
      tx_date: addMonths(tx.date, i),
    }));
    // Um único insert: ou grava todas as parcelas, ou nenhuma. Se as colunas
    // novas ainda não existirem, tenta de novo sem elas em vez de falhar.
    let result = await this.db
      .from('transactions')
      .insert(baseRows.map((r) => ({ ...r, group_id: groupId, card_id: cardId })))
      .select();
    if (result.error && isMissingColumnError(result.error)) {
      result = await this.db.from('transactions').insert(baseRows).select();
    }
    if (result.error || !result.data) {
      return this.fail('Não foi possível salvar o lançamento. Tente novamente.', result.error);
    }
    this.error.set(null);
    this.transactions.update((prev) => [...result.data.map((r) => mapTx(r as TxRow)), ...prev]);
    return true;
  }

  async updateTransaction(tx: Transacao & { id: string }): Promise<boolean> {
    const cardId = this.cardIdFor(tx.card);
    const base = {
      description: tx.desc,
      amount: tx.amount,
      category: tx.category,
      card: tx.card,
      installments: tx.installments,
      tx_date: tx.date,
    };
    let result = await this.db.from('transactions').update({ ...base, card_id: cardId }).eq('id', tx.id);
    if (result.error && isMissingColumnError(result.error)) {
      result = await this.db.from('transactions').update(base).eq('id', tx.id);
    }
    if (result.error) return this.fail('Não foi possível salvar a alteração. Tente novamente.', result.error);
    this.error.set(null);
    this.transactions.update((prev) => prev.map((t) => (t.id === tx.id ? { ...tx, cardId } : t)));
    return true;
  }

  async deleteTransaction(id: string): Promise<boolean> {
    const { error } = await this.db.from('transactions').delete().eq('id', id);
    if (error) return this.fail('Não foi possível apagar o lançamento. Tente novamente.', error);
    this.error.set(null);
    this.transactions.update((prev) => prev.filter((t) => t.id !== id));
    return true;
  }

  // Apaga esta parcela e as seguintes da mesma compra (group_id).
  async deleteInstallmentsFrom(tx: Transacao): Promise<boolean> {
    if (!tx.groupId) return this.deleteTransaction(tx.id);
    const { error } = await this.db
      .from('transactions')
      .delete()
      .eq('group_id', tx.groupId)
      .gte('tx_date', tx.date);
    if (error) return this.fail('Não foi possível apagar as parcelas. Tente novamente.', error);
    this.error.set(null);
    this.transactions.update((prev) => prev.filter((t) => !(t.groupId === tx.groupId && t.date >= tx.date)));
    return true;
  }

  // ---- carteira ----
  async addEntry(desc: string, amount: number, date: string, kind: TipoEntrada = 'entrada'): Promise<boolean> {
    const { data, error } = await this.db
      .from('wallet_entries')
      .insert({ user_id: this.uid, description: desc.trim(), amount, entry_date: date, kind })
      .select()
      .single();
    if (error || !data) return this.fail('Não foi possível salvar a entrada. Tente novamente.', error);
    this.error.set(null);
    this.entries.update((prev) => [mapEntry(data as EntryRow), ...prev]);
    return true;
  }

  async updateEntry(id: string, patch: { amount: number; date: string }): Promise<boolean> {
    const { error } = await this.db
      .from('wallet_entries')
      .update({ amount: patch.amount, entry_date: patch.date })
      .eq('id', id);
    if (error) return this.fail('Não foi possível salvar a alteração. Tente novamente.', error);
    this.error.set(null);
    this.entries.update((prev) => prev.map((e) => (e.id === id ? { ...e, amount: patch.amount, date: patch.date } : e)));
    return true;
  }

  async deleteEntry(id: string): Promise<boolean> {
    const { error } = await this.db.from('wallet_entries').delete().eq('id', id);
    if (error) return this.fail('Não foi possível apagar a entrada. Tente novamente.', error);
    this.error.set(null);
    this.entries.update((prev) => prev.filter((e) => e.id !== id));
    return true;
  }

  async setInitialBalance(amount: number, date: string): Promise<boolean> {
    const existing = this.entries().find((e) => e.kind === 'saldo_inicial');
    return existing
      ? this.updateEntry(existing.id, { amount, date })
      : this.addEntry('Saldo inicial', amount, date, 'saldo_inicial');
  }

  async saveSalary(month: string, amount: number, date: string): Promise<boolean> {
    const existing = this.salaryEntry(month);
    return existing
      ? this.updateEntry(existing.id, { amount, date })
      : this.addEntry('Salário', amount, date, 'salario');
  }

  async payInvoice(card: string, month: string): Promise<boolean> {
    if (this.isPaid(card, month)) return true;
    const amount = this.invoiceTotal(card, month);
    const base = { user_id: this.uid, card, month, amount, paid_at: todayISO() };
    let result = await this.db
      .from('invoice_payments')
      .insert({ ...base, card_id: this.cardIdFor(card) })
      .select()
      .single();
    if (result.error && isMissingColumnError(result.error)) {
      result = await this.db.from('invoice_payments').insert(base).select().single();
    }
    if (result.error || !result.data) {
      return this.fail('Não foi possível marcar a fatura como paga. Tente novamente.', result.error);
    }
    this.error.set(null);
    this.payments.update((prev) => [...prev, mapPayment(result.data as PaymentRow)]);
    return true;
  }

  async unpayInvoice(card: string, month: string): Promise<boolean> {
    const p = this.paymentOf(card, month);
    if (!p) return true;
    const { error } = await this.db.from('invoice_payments').delete().eq('id', p.id);
    if (error) return this.fail('Não foi possível desfazer o pagamento. Tente novamente.', error);
    this.error.set(null);
    this.payments.update((prev) => prev.filter((x) => x.id !== p.id));
    return true;
  }

  // Cria a conta no mês escolhido e, se repeat > 1, nos meses seguintes (mesmo valor).
  async addExpenses(e: { desc: string; amount: number; category: CategoriaConta; month: string; repeat: number }): Promise<boolean> {
    const n = Math.min(60, Math.max(1, Math.floor(e.repeat) || 1));
    const rows = Array.from({ length: n }, (_, i) => ({
      user_id: this.uid,
      description: e.desc,
      amount: e.amount,
      category: e.category,
      month: addMonthKey(e.month, i),
    }));
    const { data, error } = await this.db.from('monthly_expenses').insert(rows).select();
    if (error || !data) return this.fail('Não foi possível salvar a conta do mês. Tente novamente.', error);
    this.error.set(null);
    this.expenses.update((prev) => [...prev, ...data.map((r) => mapExpense(r as ExpenseRow))]);
    return true;
  }

  async deleteExpense(id: string): Promise<boolean> {
    const { error } = await this.db.from('monthly_expenses').delete().eq('id', id);
    if (error) return this.fail('Não foi possível apagar a conta. Tente novamente.', error);
    this.error.set(null);
    this.expenses.update((prev) => prev.filter((e) => e.id !== id));
    return true;
  }

  async setExpensePaid(id: string, paid: boolean): Promise<boolean> {
    const paidAt = paid ? todayISO() : null;
    const { error } = await this.db.from('monthly_expenses').update({ paid_at: paidAt }).eq('id', id);
    if (error) return this.fail('Não foi possível atualizar a conta. Tente novamente.', error);
    this.error.set(null);
    this.expenses.update((prev) => prev.map((e) => (e.id === id ? { ...e, paidAt } : e)));
    return true;
  }

  async saveSettings(a: Ajustes): Promise<boolean> {
    const { error } = await this.db
      .from('settings')
      .upsert({ user_id: this.uid, warn_pct: a.warnPct, alert_pct: a.alertPct }, { onConflict: 'user_id' });
    if (error) return this.fail('Não foi possível salvar os alertas. Tente novamente.', error);
    this.error.set(null);
    this.settings.set(a);
    return true;
  }

  // ---- categories ----
  async addCategory(name: string, budget: number): Promise<void> {
    if (!name.trim()) return;
    if (this.categories().some((c) => c.name.toLowerCase() === name.trim().toLowerCase())) return;
    const { data, error } = await this.db
      .from('categories')
      .insert({ user_id: this.uid, name: name.trim(), budget: budget || 0 })
      .select()
      .single();
    if (error || !data) return console.error(error);
    this.categories.update((prev) => [...prev, mapCategory(data) as any]);
  }

  async removeCategory(name: string): Promise<void> {
    const cat = this.categories().find((c) => c.name === name);
    if (!cat) return;
    const { error } = await this.db.from('categories').delete().eq('id', (cat as any).id);
    if (error) return console.error(error);
    this.categories.update((prev) => prev.filter((c) => c.name !== name));
  }

  async updateCategoryBudget(name: string, budget: number): Promise<void> {
    const cat = this.categories().find((c) => c.name === name);
    if (!cat) return;
    const { error } = await this.db
      .from('categories')
      .update({ budget: budget || 0 })
      .eq('id', (cat as any).id);
    if (error) return console.error(error);
    this.categories.update((prev) =>
      prev.map((c) => (c.name === name ? { ...c, budget: budget || 0 } : c))
    );
  }

  // ---- cards ----
  async addCard(name: string, limit: number, dueDay: number | null, closingDay: number | null): Promise<boolean> {
    if (!name.trim()) return false;
    if (this.cards().some((c) => c.name.toLowerCase() === name.trim().toLowerCase())) {
      return this.fail('Já existe um cartão com esse nome.');
    }
    const { data, error } = await this.db
      .from('cards')
      .insert({
        user_id: this.uid,
        name: name.trim(),
        card_limit: limit || 0,
        due_day: dueDay,
        closing_day: closingDay,
      })
      .select()
      .single();
    if (error || !data) return this.fail('Não foi possível adicionar o cartão. Tente novamente.', error);
    this.error.set(null);
    this.cards.update((prev) => [...prev, mapCard(data as CardRow)]);
    return true;
  }

  async removeCard(name: string): Promise<boolean> {
    const card = this.cards().find((c) => c.name === name);
    if (!card) return false;
    const { error } = await this.db.from('cards').delete().eq('id', card.id);
    if (error) return this.fail('Não foi possível remover o cartão. Tente novamente.', error);
    this.error.set(null);
    this.cards.update((prev) => prev.filter((c) => c.name !== name));
    return true;
  }

  async updateCardLimit(name: string, limit: number): Promise<boolean> {
    return this.patchCard(name, { card_limit: limit || 0 }, { limit: limit || 0 });
  }

  async updateCardDueDay(name: string, dueDay: number | null): Promise<boolean> {
    return this.patchCard(name, { due_day: dueDay }, { dueDay });
  }

  async updateCardClosingDay(name: string, closingDay: number | null): Promise<boolean> {
    return this.patchCard(name, { closing_day: closingDay }, { closingDay });
  }

  private async patchCard(
    name: string,
    dbPatch: Partial<{ card_limit: number; due_day: number | null; closing_day: number | null }>,
    localPatch: Partial<Cartao>
  ): Promise<boolean> {
    const card = this.cards().find((c) => c.name === name);
    if (!card) return false;
    const { error } = await this.db.from('cards').update(dbPatch).eq('id', card.id);
    if (error) return this.fail('Não foi possível atualizar o cartão. Tente novamente.', error);
    this.error.set(null);
    this.cards.update((prev) => prev.map((c) => (c.name === name ? { ...c, ...localPatch } : c)));
    return true;
  }

  isCategoryInUse(name: string): boolean {
    return this.transactions().some((t: Transacao) => t.category === name);
  }
  isCardInUse(name: string): boolean {
    return this.transactions().some((t: Transacao) => t.card === name);
  }
}