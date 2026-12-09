import { Injectable, computed, effect, signal } from '@angular/core';
import { SupabaseService } from './supabase.service';
import {
  Ajustes, Cartao, Categoria, Entrada, Pagamento, TipoEntrada, Transacao, PIX,
  addMonths, currentMonth, dueMonthOf, splitAmount, todayISO,
} from '../models';

function mapTx(row: any): Transacao {
  return {
    id: row.id,
    desc: row.description,
    amount: Number(row.amount),
    category: row.category,
    card: row.card,
    installments: row.installments,
    date: row.tx_date,
    createdAt: Date.parse(row.created_at),
  };
}
function mapCategory(row: any): Categoria & { id: string } {
  return { id: row.id, name: row.name, budget: Number(row.budget) };
}
function mapCard(row: any): Cartao & { id: string } {
  return {
    id: row.id,
    name: row.name,
    limit: Number(row.card_limit),
    dueDay: row.due_day ?? null,
    closingDay: row.closing_day ?? null,
  };
}
function mapEntry(row: any): Entrada {
  return {
    id: row.id,
    desc: row.description,
    amount: Number(row.amount),
    date: row.entry_date,
    kind: row.kind,
  };
}
function mapPayment(row: any): Pagamento {
  return {
    id: row.id,
    card: row.card,
    month: row.month,
    amount: Number(row.amount),
    paidAt: row.paid_at,
  };
}

export interface Saude {
  total: number; // soma das faturas que vencem no mês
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
  type: 'entrada' | 'pix' | 'fatura';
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
  readonly settings = signal<Ajustes>({ warnPct: 60, alertPct: 80 });
  readonly loading = signal(true);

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

  // Faturas do mês que ainda faltam pagar.
  unpaidInvoicesTotal(month: string): number {
    return this.cards()
      .filter((c) => !this.isPaid(c.name, month))
      .reduce((s, c) => s + this.invoiceTotal(c.name, month), 0);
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
    const total = this.monthInvoicesTotal(month);
    const sal = this.salaryFor(month);
    if (!sal || !(sal.amount > 0)) {
      return { total, salary: null, salaryIsReference: false, pct: null, level: 'nosalary' };
    }
    const pct = (total / sal.amount) * 100;
    const { warnPct, alertPct } = this.settings();
    const level = pct >= 100 ? 'over' : pct >= alertPct ? 'alert' : pct >= warnPct ? 'warn' : 'ok';
    return { total, salary: sal.amount, salaryIsReference: sal.reference, pct, level };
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
        }
      },
      { allowSignalWrites: true }
    );
  }

  private async loadAll(): Promise<void> {
    this.loading.set(true);
    const [txRes, catRes, cardRes, entryRes, payRes, setRes] = await Promise.all([
      this.db.from('transactions').select('*').order('created_at', { ascending: false }),
      this.db.from('categories').select('*').order('created_at', { ascending: true }),
      this.db.from('cards').select('*').order('created_at', { ascending: true }),
      this.db.from('wallet_entries').select('*').order('entry_date', { ascending: false }),
      this.db.from('invoice_payments').select('*'),
      this.db.from('settings').select('*').maybeSingle(),
    ]);

    this.transactions.set((txRes.data ?? []).map(mapTx) as any);
    this.categories.set((catRes.data ?? []).map(mapCategory) as any);
    this.cards.set((cardRes.data ?? []).map(mapCard) as any);
    this.entries.set((entryRes.data ?? []).map(mapEntry));
    this.payments.set((payRes.data ?? []).map(mapPayment));
    if (setRes.data) {
      this.settings.set({ warnPct: Number(setRes.data.warn_pct), alertPct: Number(setRes.data.alert_pct) });
    }
    if (entryRes.error || payRes.error) {
      console.error('Tabelas da carteira não encontradas. Rode o arquivo supabase-carteira.sql no Supabase.', entryRes.error ?? payRes.error);
    }

    this.loading.set(false);
  }

  // ---- transactions ----
  // Compra parcelada vira um lançamento por mês. tx.amount é o valor TOTAL da compra.
  async addTransaction(tx: Omit<Transacao, 'id' | 'createdAt'>): Promise<boolean> {
    const n = tx.card === PIX ? 1 : Math.max(1, Math.floor(tx.installments));
    const rows = splitAmount(tx.amount, n).map((amount, i) => ({
      user_id: this.uid,
      description: n > 1 ? `${tx.desc} (${i + 1}/${n})` : tx.desc,
      amount,
      category: tx.category,
      card: tx.card,
      installments: n,
      tx_date: addMonths(tx.date, i),
    }));
    // Um único insert: ou grava todas as parcelas, ou nenhuma.
    const { data, error } = await this.db.from('transactions').insert(rows).select();
    if (error || !data) {
      console.error(error);
      return false;
    }
    this.transactions.update((prev) => [...(data.map(mapTx) as any[]), ...prev]);
    return true;
  }

  async updateTransaction(tx: Transacao & { id: string }): Promise<void> {
    const { error } = await this.db
      .from('transactions')
      .update({
        description: tx.desc,
        amount: tx.amount,
        category: tx.category,
        card: tx.card,
        installments: tx.installments,
        tx_date: tx.date,
      })
      .eq('id', tx.id);
    if (error) return console.error(error);
    this.transactions.update((prev) => prev.map((t) => (t.id === tx.id ? tx : t)));
  }

  async deleteTransaction(id: string): Promise<void> {
    const { error } = await this.db.from('transactions').delete().eq('id', id);
    if (error) return console.error(error);
    this.transactions.update((prev) => prev.filter((t) => t.id !== id));
  }

  // ---- carteira ----
  async addEntry(desc: string, amount: number, date: string, kind: TipoEntrada = 'entrada'): Promise<boolean> {
    const { data, error } = await this.db
      .from('wallet_entries')
      .insert({ user_id: this.uid, description: desc.trim(), amount, entry_date: date, kind })
      .select()
      .single();
    if (error || !data) {
      console.error(error);
      return false;
    }
    this.entries.update((prev) => [mapEntry(data), ...prev]);
    return true;
  }

  async updateEntry(id: string, patch: { amount: number; date: string }): Promise<boolean> {
    const { error } = await this.db
      .from('wallet_entries')
      .update({ amount: patch.amount, entry_date: patch.date })
      .eq('id', id);
    if (error) {
      console.error(error);
      return false;
    }
    this.entries.update((prev) => prev.map((e) => (e.id === id ? { ...e, amount: patch.amount, date: patch.date } : e)));
    return true;
  }

  async deleteEntry(id: string): Promise<void> {
    const { error } = await this.db.from('wallet_entries').delete().eq('id', id);
    if (error) return console.error(error);
    this.entries.update((prev) => prev.filter((e) => e.id !== id));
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
    const { data, error } = await this.db
      .from('invoice_payments')
      .insert({ user_id: this.uid, card, month, amount, paid_at: todayISO() })
      .select()
      .single();
    if (error || !data) {
      console.error(error);
      return false;
    }
    this.payments.update((prev) => [...prev, mapPayment(data)]);
    return true;
  }

  async unpayInvoice(card: string, month: string): Promise<void> {
    const p = this.paymentOf(card, month);
    if (!p) return;
    const { error } = await this.db.from('invoice_payments').delete().eq('id', p.id);
    if (error) return console.error(error);
    this.payments.update((prev) => prev.filter((x) => x.id !== p.id));
  }

  async saveSettings(a: Ajustes): Promise<boolean> {
    const { error } = await this.db
      .from('settings')
      .upsert({ user_id: this.uid, warn_pct: a.warnPct, alert_pct: a.alertPct }, { onConflict: 'user_id' });
    if (error) {
      console.error(error);
      return false;
    }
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
  async addCard(name: string, limit: number, dueDay: number | null, closingDay: number | null): Promise<void> {
    if (!name.trim()) return;
    if (this.cards().some((c) => c.name.toLowerCase() === name.trim().toLowerCase())) return;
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
    if (error || !data) return console.error(error);
    this.cards.update((prev) => [...prev, mapCard(data) as any]);
  }

  async removeCard(name: string): Promise<void> {
    const card = this.cards().find((c) => c.name === name);
    if (!card) return;
    const { error } = await this.db.from('cards').delete().eq('id', (card as any).id);
    if (error) return console.error(error);
    this.cards.update((prev) => prev.filter((c) => c.name !== name));
  }

  async updateCardLimit(name: string, limit: number): Promise<void> {
    await this.patchCard(name, { card_limit: limit || 0 }, { limit: limit || 0 });
  }

  async updateCardDueDay(name: string, dueDay: number | null): Promise<void> {
    await this.patchCard(name, { due_day: dueDay }, { dueDay });
  }

  async updateCardClosingDay(name: string, closingDay: number | null): Promise<void> {
    await this.patchCard(name, { closing_day: closingDay }, { closingDay });
  }

  private async patchCard(name: string, dbPatch: any, localPatch: Partial<Cartao>): Promise<void> {
    const card = this.cards().find((c) => c.name === name);
    if (!card) return;
    const { error } = await this.db.from('cards').update(dbPatch).eq('id', (card as any).id);
    if (error) return console.error(error);
    this.cards.update((prev) => prev.map((c) => (c.name === name ? { ...c, ...localPatch } : c)));
  }

  isCategoryInUse(name: string): boolean {
    return this.transactions().some((t: Transacao) => t.category === name);
  }
  isCardInUse(name: string): boolean {
    return this.transactions().some((t: Transacao) => t.card === name);
  }
}