import { Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DataService } from '../../services/data.service';
import { CategoriaConta, Despesa, addMonthKey, colorFor, currentMonth, fmtBRL, labelConta, monthLabel } from '../../models';

@Component({
  selector: 'app-resumo',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="stack">
      <div class="month-nav">
        <button class="nav-arrow" (click)="shift(-1)" aria-label="Mês anterior">‹</button>
        <span class="month-name">{{ label() }}</span>
        <button class="nav-arrow" (click)="shift(1)" aria-label="Próximo mês">›</button>
      </div>

      <!-- DESPESAS X SALARIO -->
      <div class="card health" [ngClass]="'lv-' + h().level">
        <div class="section-title">Despesas x salário</div>

        <ng-container *ngIf="h().level !== 'nosalary'; else noSalary">
          <div class="pct mono">{{ hidden() ? '••' : (h().pct! | number: '1.0-0') }}% <span class="pct-sub">do salário</span></div>
          <div class="meter">
            <div class="meter-fill" [style.width.%]="min100(h().pct!)"></div>
            <span class="tick" [style.left.%]="data.settings().warnPct"></span>
            <span class="tick" [style.left.%]="data.settings().alertPct"></span>
          </div>
          <p class="msg">{{ message() }}</p>
        </ng-container>
        <ng-template #noSalary>
          <p class="msg">Informe seu salário na aba <b>Carteira</b> para o app avisar quando as despesas estiverem altas.</p>
        </ng-template>

        <div class="line"><span>Total de cartões</span><span class="mono">{{ money(h().cards) }}</span></div>
        <div class="line"><span>Água</span><span class="mono">{{ money(bills('agua')) }}</span></div>
        <div class="line"><span>Luz</span><span class="mono">{{ money(bills('luz')) }}</span></div>
        <div class="line"><span>Investimentos</span><span class="mono">{{ money(bills('investimentos')) }}</span></div>
        <div class="line" *ngIf="bills('outras') > 0"><span>Outras contas</span><span class="mono">{{ money(bills('outras')) }}</span></div>
        <div class="line total"><span>Total de despesas</span><span class="mono">{{ money(h().total) }}</span></div>

        <ng-container *ngIf="h().level !== 'nosalary'">
          <div class="line">
            <span>Salário{{ h().salaryIsReference ? ' (do mês anterior)' : '' }}</span>
            <span class="mono">{{ money(h().salary!) }}</span>
          </div>
          <div class="line"><span>Sobra do salário</span><span class="mono" [class.neg]="h().salary! - h().total < 0">{{ money(h().salary! - h().total) }}</span></div>
        </ng-container>
        <div class="line" *ngIf="data.saldo() !== null">
          <span>Saldo em conta</span><span class="mono">{{ money(data.saldo()!) }}</span>
        </div>
        <div class="line" *ngIf="data.saldo() !== null">
          <span>Saldo após pagar o que falta</span>
          <span class="mono" [class.neg]="data.saldo()! - data.unpaidInvoicesTotal(month()) < 0">{{ money(data.saldo()! - data.unpaidInvoicesTotal(month())) }}</span>
        </div>
        <p class="note" *ngIf="h().salaryIsReference">Você ainda não informou o salário deste mês. Estou usando o último informado. Ajuste na aba Carteira.</p>
      </div>

      <!-- FATURAS -->
      <div class="group">
        <div class="section-header">
          <span class="section-title">Faturas · {{ label() }}</span>
          <div class="header-actions">
            <button class="icon-btn" (click)="hidden.set(!hidden())" [title]="hidden() ? 'Mostrar valores' : 'Esconder valores'">
              <svg *ngIf="!hidden()" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="var(--ink-soft)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>
              <svg *ngIf="hidden()" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="var(--ink-soft)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c6.5 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68M6.61 6.61A13.53 13.53 0 0 0 2 11s3.5 7 10 7a9.74 9.74 0 0 0 5.39-1.61M2 2l20 20"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/></svg>
            </button>
          </div>
        </div>

        <div class="card bank" *ngFor="let c of data.cards()" [style.borderLeftColor]="colorFor(c.name, data.cards())">
          <div class="dotted">
            <span class="mono">{{ c.name }}</span>
            <span class="dots"></span>
            <span class="mono">{{ hidden() ? '••••' : money(data.invoiceTotal(c.name, month())) }}</span>
          </div>
          <div class="days">
            <span *ngIf="c.closingDay">fecha dia {{ c.closingDay }}</span>
            <span *ngIf="c.dueDay">vence dia {{ c.dueDay }}</span>
            <span *ngIf="!c.closingDay && !c.dueDay">defina fechamento e vencimento na aba Cartões</span>
          </div>

          <div class="paid-badge" *ngIf="data.paymentOf(c.name, month()) as p">
            ✓ Paga em {{ fmtDate(p.paidAt) }}
          </div>

          <ng-container *ngIf="c.limit > 0">
            <div class="progress">
              <div class="progress-fill" [style.width.%]="pct(data.openTotal(c.name), c.limit)" [style.background]="colorFor(c.name, data.cards())"></div>
            </div>
            <div class="progress-note" [style.color]="data.openTotal(c.name) > c.limit ? 'var(--stamp)' : 'var(--ink-soft)'">
              limite disponível: {{ hidden() ? '••••' : money(availLimit(data.openTotal(c.name), c.limit)) }}
            </div>
          </ng-container>

          <div class="actions">
            <button class="link-btn" *ngIf="!data.isPaid(c.name, month()) && data.invoiceTotal(c.name, month()) > 0" (click)="pay(c.name)">Marcar como paga</button>
            <button class="link-btn muted" *ngIf="data.isPaid(c.name, month())" (click)="unpay(c.name)">Desfazer pagamento</button>
            <button class="link-btn" (click)="toggleNext(c.name)">
              {{ openNext() === c.name ? 'Ocultar próxima fatura' : 'Ver próxima fatura' }}
            </button>
          </div>

          <div class="next-box" *ngIf="openNext() === c.name">
            <div class="dotted">
              <span class="mono strong">{{ nextLabel() }}</span>
              <span class="dots"></span>
              <span class="mono strong">{{ hidden() ? '••••' : money(data.invoiceTotal(c.name, nextMonth())) }}</span>
            </div>
            <div class="next-item" *ngFor="let t of data.invoiceItems(c.name, nextMonth())">
              <span>{{ t.desc }}</span>
              <span class="mono">{{ hidden() ? '••••' : money(t.amount) }}</span>
            </div>
            <p class="next-empty" *ngIf="!data.invoiceItems(c.name, nextMonth()).length">Nada lançado para o próximo mês.</p>
          </div>
        </div>
        <p class="empty" *ngIf="!data.cards().length">Nenhum cartão cadastrado ainda.</p>
      </div>

      <!-- CONTAS DO MES -->
      <div class="card">
        <div class="section-title">Contas do mês · {{ label() }}</div>
        <div class="bill" *ngFor="let e of data.expensesOf(month())">
          <div class="bill-info">
            <div class="bill-name">{{ e.desc }}</div>
            <div class="bill-meta">{{ e.paidAt ? 'Paga em ' + fmtDate(e.paidAt) : 'Em aberto' }}<ng-container *ngIf="catLabel(e.category) !== e.desc"> · {{ catLabel(e.category) }}</ng-container></div>
          </div>
          <div class="mono bill-amount">{{ hidden() ? '••••' : money(e.amount) }}</div>
          <button class="link-btn" [class.muted]="!!e.paidAt" (click)="toggleBill(e)">{{ e.paidAt ? 'Desfazer' : 'Pagar' }}</button>
          <button class="trash" (click)="removeBill(e)" aria-label="Apagar conta">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/></svg>
          </button>
        </div>
        <p class="empty small" *ngIf="!data.expensesOf(month()).length">Nenhuma conta neste mês. Na aba Lançar, escolha "Conta do mês".</p>
      </div>

      <button class="export-btn" (click)="exportCsv()">Exportar planilha (CSV)</button>
    </div>
  `,
  styles: [`
    .stack { display: flex; flex-direction: column; gap: 16px; }
    .card { background: var(--paper-raised); border: 1px solid var(--rule); border-radius: 10px; padding: 16px; }
    .mono { font-family: var(--mono); }
    .strong { font-weight: 700; }
    .neg { color: var(--stamp); }

    .month-nav { display: flex; align-items: center; justify-content: space-between; }
    .month-name { font-weight: 700; color: var(--ink); display: inline-block; }
    .month-name::first-letter { text-transform: uppercase; }
    .nav-arrow { font-size: 24px; line-height: 1; padding: 2px 14px; color: var(--ink-soft); }

    .section-header { display: flex; align-items: center; justify-content: space-between; }
    .section-title { font-size: 11px; text-transform: uppercase; letter-spacing: .06em; font-weight: 700; color: var(--ink-soft); }
    .header-actions { display: flex; align-items: center; gap: 10px; }
    .icon-btn { color: var(--ink-soft); display: flex; }
    .group { display: flex; flex-direction: column; gap: 12px; }
    .group .section-header { padding: 0 4px; }

    .health { border-left: 6px solid var(--good); }
    .health.lv-warn { border-left-color: #B4791E; background: #F6EEDC; }
    .health.lv-alert, .health.lv-over { border-left-color: var(--stamp); background: var(--stamp-soft); }
    .health.lv-nosalary { border-left-color: var(--rule); }
    .pct { font-size: 30px; font-weight: 700; color: var(--ink); margin-top: 6px; }
    .pct-sub { font-size: 13px; font-weight: 400; color: var(--ink-soft); font-family: var(--sans); }
    .meter { position: relative; height: 8px; border-radius: 999px; background: var(--rule); margin: 10px 0 8px; overflow: hidden; }
    .meter-fill { height: 100%; border-radius: 999px; background: var(--good); }
    .lv-warn .meter-fill { background: #B4791E; }
    .lv-alert .meter-fill, .lv-over .meter-fill { background: var(--stamp); }
    .tick { position: absolute; top: 0; bottom: 0; width: 2px; background: var(--paper-raised); }
    .msg { font-size: 13px; color: var(--ink); line-height: 1.4; margin: 0 0 8px; }
    .line { display: flex; justify-content: space-between; gap: 8px; font-size: 13px; padding-top: 8px; margin-top: 8px; border-top: 1px solid var(--rule); color: var(--ink-soft); }
    .line .mono { color: var(--ink); font-weight: 600; }
    .line.total { color: var(--ink); font-weight: 700; border-top: 2px solid var(--ink); }
    .line .mono.neg { color: var(--stamp); }
    .note { font-size: 11px; color: var(--ink-soft); margin: 10px 0 0; line-height: 1.4; }

    .card.bank { border-left: 6px solid; box-shadow: 0 2px 6px rgba(42, 38, 34, .08); }
    .dotted { display: flex; align-items: baseline; gap: 8px; }
    .dotted .mono { color: var(--ink); font-weight: 500; }
    .dots { flex: 1; border-bottom: 1px dotted var(--rule); margin-bottom: 3px; }
    .days { display: flex; gap: 12px; font-size: 11px; color: var(--ink-soft); margin-top: 2px; }
    .paid-badge { display: inline-block; margin-top: 8px; font-size: 12px; font-weight: 600; color: var(--good); background: var(--good-soft); border-radius: 999px; padding: 3px 10px; }
    .progress { height: 6px; border-radius: 999px; overflow: hidden; background: var(--rule); margin-top: 8px; }
    .progress-fill { height: 100%; border-radius: 999px; }
    .progress-note { font-size: 11px; margin-top: 2px; }
    .actions { display: flex; flex-wrap: wrap; gap: 4px 16px; margin-top: 6px; }
    .link-btn { font-size: 12px; font-weight: 600; color: var(--stamp); text-decoration: underline; padding: 4px 0; }
    .link-btn.muted { color: var(--ink-soft); }
    .next-box { margin-top: 8px; padding: 10px; border: 1px dashed var(--rule); border-radius: 8px; }
    .next-item { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; color: var(--ink-soft); margin-top: 6px; }
    .next-empty { font-size: 12px; color: var(--ink-soft); margin: 6px 0 0; }
    .bill { display: flex; align-items: center; gap: 10px; padding: 10px 0; border-top: 1px solid var(--rule); }
    .bill:first-of-type { margin-top: 8px; }
    .bill-info { flex: 1; min-width: 0; }
    .bill-name { font-size: 14px; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .bill-meta { font-size: 11px; color: var(--ink-soft); }
    .bill-amount { font-size: 14px; font-weight: 600; flex-shrink: 0; }
    .trash { color: var(--ink-soft); flex-shrink: 0; }
    .empty.small { font-size: 12px; padding: 12px 0 0; text-align: left; }
    .empty { font-size: 14px; text-align: center; color: var(--ink-soft); padding: 24px 0; }
    .export-btn { width: 100%; padding: 14px; border-radius: 10px; font-weight: 600; background: var(--stamp); color: var(--paper-raised); }
  `],
})
export class ResumoComponent {
  colorFor = colorFor;
  fmtBRL = fmtBRL;

  month = signal(currentMonth());
  hidden = signal(false);
  openNext = signal<string | null>(null);

  constructor(public data: DataService) {}

  money = (n: number) => fmtBRL(n);
  h = () => this.data.health(this.month());
  label = () => monthLabel(this.month());
  nextMonth = () => addMonthKey(this.month(), 1);
  nextLabel = () => monthLabel(this.nextMonth());
  min100 = (n: number) => Math.min(100, Math.max(0, n));
  fmtDate = (iso: string) => iso.split('-').reverse().join('/');
  catLabel = labelConta;
  bills = (c: CategoriaConta) => this.data.billsTotal(this.month(), c);

  toggleBill(e: Despesa): void {
    if (e.paidAt) {
      if (!confirm(`Desfazer o pagamento de "${e.desc}"? O valor volta para o saldo.`)) return;
      this.data.setExpensePaid(e.id, false);
      return;
    }
    const aviso = this.data.saldo() === null ? '' : ` Vai descontar ${fmtBRL(e.amount)} do saldo da carteira.`;
    if (!confirm(`Marcar "${e.desc}" como paga?${aviso}`)) return;
    this.data.setExpensePaid(e.id, true);
  }

  removeBill(e: Despesa): void {
    if (!confirm(`Apagar a conta "${e.desc}" de ${monthLabel(e.month)}?`)) return;
    this.data.deleteExpense(e.id);
  }

  shift(n: number): void {
    this.month.set(addMonthKey(this.month(), n));
    this.openNext.set(null);
  }

  message(): string {
    const { warnPct, alertPct } = this.data.settings();
    switch (this.h().level) {
      case 'over': return 'As despesas deste mês são maiores que o seu salário. Situação crítica.';
      case 'alert': return `Cuidado: as despesas passam de ${alertPct}% do salário. Evite novas compras no cartão.`;
      case 'warn': return `Atenção: as despesas já passam de ${warnPct}% do salário.`;
      default: return 'Despesas dentro do saudável.';
    }
  }

  pay(card: string): void {
    const total = this.data.invoiceTotal(card, this.month());
    const aviso = this.data.saldo() === null ? '' : ` Vai descontar ${fmtBRL(total)} do saldo da carteira.`;
    if (!confirm(`Marcar a fatura de ${card} (${this.label()}) como paga?${aviso}`)) return;
    this.data.payInvoice(card, this.month());
  }

  unpay(card: string): void {
    if (!confirm(`Desfazer o pagamento da fatura de ${card}? O valor volta para o saldo.`)) return;
    this.data.unpayInvoice(card, this.month());
  }

  toggleNext(card: string): void {
    this.openNext.set(this.openNext() === card ? null : card);
  }

  pct(value: number, max: number): number {
    return max > 0 ? Math.min(100, (value / max) * 100) : 0;
  }

  availLimit(total: number, limit: number): number {
    return Math.max(0, limit - total);
  }

  // Um bloco por fatura de cartão (agrupada pelo mês de vencimento) e um por mês de Pix.
  private details(money: (n: number) => string, text: (v: string) => string): string[][] {
    const groups = new Map<string, { title: string; items: ReturnType<DataService['transactions']> }>();
    const sorted = [...this.data.transactions()].sort((a, b) => a.date.localeCompare(b.date));
    for (const t of sorted) {
      const due = this.data.dueMonthOfTx(t);
      const key = due ? `${t.card}|${due}` : `Pix|${t.date.slice(0, 7)}`;
      const title = due
        ? `${t.card} - fatura de ${monthLabel(due)}${this.data.isPaid(t.card, due) ? ' (paga)' : ''}`
        : `Pix - ${monthLabel(t.date.slice(0, 7))}`;
      const g = groups.get(key) ?? { title, items: [] };
      g.items.push(t);
      groups.set(key, g);
    }
    return [...groups.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .flatMap(([, g]) => [
        [],
        [text(g.title)],
        ['Data', 'Descrição', 'Valor'],
        ...g.items.map((t) => [this.fmtDate(t.date), text(t.desc), money(t.amount)]),
        ['', 'TOTAL', money(g.items.reduce((s, t) => s + t.amount, 0))],
      ]);
  }

  // CSV no padrão do Excel em português: separador ";" e vírgula decimal.
  exportCsv(): void {
    const money = (n: number) => n.toFixed(2).replace('.', ',');
    // Aspas protegem o separador; o apóstrofo impede que um texto vire fórmula.
    const text = (v: string) => `"${(/^[=+\-@]/.test(v) ? "'" + v : v).replace(/"/g, '""')}"`;
    const m = this.month();
    const h = this.h();
    const rows: string[][] = [
      [text(`RESUMO DE ${monthLabel(m).toUpperCase()}`)],
      ['Salário', h.salary === null ? '' : money(h.salary)],
      ['Total de cartões', money(h.cards)],
      ['Água', money(this.bills('agua'))],
      ['Luz', money(this.bills('luz'))],
      ['Investimentos', money(this.bills('investimentos'))],
      ['Outras contas', money(this.bills('outras'))],
      ['Total de despesas', money(h.total)],
      ['% do salário', h.pct === null ? '' : h.pct.toFixed(0) + '%'],
      ['Situação', text(h.level === 'nosalary' ? 'Salário não informado' : this.message())],
      ['Saldo em conta', this.data.saldo() === null ? '' : money(this.data.saldo()!)],
      [],
      ['RESUMO POR CARTÃO'],
      ['Cartão', 'Fecha (dia)', 'Vence (dia)', 'Limite', `Fatura ${monthLabel(m)}`, 'Situação', `Fatura ${this.nextLabel()}`, 'Limite disponível'],
      ...this.data.cards().map((c) => [
        text(c.name),
        String(c.closingDay ?? ''),
        String(c.dueDay ?? ''),
        money(c.limit),
        money(this.data.invoiceTotal(c.name, m)),
        this.data.isPaid(c.name, m) ? 'Paga' : 'Em aberto',
        money(this.data.invoiceTotal(c.name, this.nextMonth())),
        money(this.availLimit(this.data.openTotal(c.name), c.limit)),
      ]),
      [],
      ['CONTAS DO MÊS'],
      ['Tipo', 'Descrição', 'Valor', 'Situação'],
      ...this.data.expensesOf(m).map((e) => [text(labelConta(e.category)), text(e.desc), money(e.amount), e.paidAt ? 'Paga' : 'Em aberto']),
      [],
      ['DETALHAMENTO DAS FATURAS'],
      ...this.details(money, text),
    ];
    const csv = '﻿' + rows.map((r) => r.join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `resumo-contas-${m}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }
}
