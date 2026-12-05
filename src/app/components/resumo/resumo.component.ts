import { Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DataService } from '../../services/data.service';
import { colorFor, fmtBRL } from '../../models';

@Component({
  selector: 'app-resumo',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="stack">
      <!-- GASTO POR CARTAO -->
      <div class="group">
        <div class="section-header">
          <span class="section-title">Fatura atual · {{ monthName(0) }}</span>
          <div class="header-actions">
            <button class="icon-btn" (click)="cardHidden.set(!cardHidden())" [title]="cardHidden() ? 'Mostrar valores' : 'Esconder valores'">
              <svg *ngIf="!cardHidden()" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="var(--ink-soft)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>
              <svg *ngIf="cardHidden()" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="var(--ink-soft)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c6.5 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68M6.61 6.61A13.53 13.53 0 0 0 2 11s3.5 7 10 7a9.74 9.74 0 0 0 5.39-1.61M2 2l20 20"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/></svg>
            </button>
            <button class="icon-btn" (click)="cardCollapsed.set(!cardCollapsed())">
              <svg [style.transform]="cardCollapsed() ? 'rotate(-90deg)' : 'rotate(0)'" style="transition: transform .15s" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="var(--ink-soft)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>
            </button>
          </div>
        </div>
        <div class="detail-list" *ngIf="!cardCollapsed()">
          <div class="card bank" *ngFor="let c of data.byCard()" [style.borderLeftColor]="colorFor(c.name, data.cards())">
            <div class="dotted">
              <span class="mono">
                {{ c.name }}
                <span class="due" *ngIf="c.dueDay">· vence dia {{ c.dueDay }}</span>
              </span>
              <span class="dots"></span>
              <span class="mono">{{ cardHidden() ? '••••' : fmtBRL(invoice(c.name, 0)) }}</span>
            </div>
            <ng-container *ngIf="c.limit > 0">
              <div class="progress">
                <div class="progress-fill" [style.width.%]="pct(openTotal(c.name), c.limit)" [style.background]="colorFor(c.name, data.cards())"></div>
              </div>
              <div class="progress-note" [style.color]="openTotal(c.name) > c.limit ? 'var(--stamp)' : 'var(--ink-soft)'">
                disponível: {{ cardHidden() ? '••••' : fmtBRL(availLimit(openTotal(c.name), c.limit)) }}
              </div>
            </ng-container>
            <button class="next-btn" (click)="toggleNext(c.name)">
              {{ openNext() === c.name ? 'Ocultar próxima fatura' : 'Ver próxima fatura' }}
            </button>
            <div class="next-box" *ngIf="openNext() === c.name">
              <div class="dotted">
                <span class="mono strong">{{ monthName(1) }}</span>
                <span class="dots"></span>
                <span class="mono strong">{{ cardHidden() ? '••••' : fmtBRL(invoice(c.name, 1)) }}</span>
              </div>
              <div class="next-item" *ngFor="let t of items(c.name, 1)">
                <span>{{ t.desc }}</span>
                <span class="mono">{{ cardHidden() ? '••••' : fmtBRL(t.amount) }}</span>
              </div>
              <p class="next-empty" *ngIf="!items(c.name, 1).length">Nada lançado para o próximo mês.</p>
            </div>
          </div>
          <p class="empty" *ngIf="!data.byCard().length">Nenhum cartão cadastrado ainda.</p>
        </div>
      </div>

      <div class="card">
        <div class="dotted total">
          <span class="mono strong">TOTAL DAS FATURAS</span>
          <span class="dots"></span>
          <span class="mono strong">{{ cardHidden() ? '••••' : fmtBRL(totalInvoices()) }}</span>
        </div>
        <p class="empty small">Soma das faturas atuais de todos os cartões.</p>
      </div>

      <button class="export-btn" (click)="exportCsv()">Exportar planilha (CSV)</button>
    </div>
  `,
  styles: [`
    .stack { display: flex; flex-direction: column; gap: 16px; }
    .card { background: var(--paper-raised); border: 1px solid var(--rule); border-radius: 10px; padding: 16px; }
    .section-header { display: flex; align-items: center; justify-content: space-between; }
    .section-title { font-size: 11px; text-transform: uppercase; letter-spacing: .06em; font-weight: 700; color: var(--ink-soft); }
    .header-actions { display: flex; align-items: center; gap: 10px; }
    .icon-btn { color: var(--ink-soft); display: flex; }
    .icon-btn-light { color: #C9C4B8; display: flex; }

    .sub-block { margin-top: 14px; }
    .sub-block.bordered { margin-top: 18px; padding-top: 16px; border-top: 1px solid #4A453D; }
    .balance-top { display: flex; align-items: center; justify-content: space-between; }
    .light { color: #C9C4B8; }
    .balance { font-size: 28px; font-weight: 700; font-family: var(--mono); margin-top: 4px; }
    .balance-row {
      display: flex; align-items: center; justify-content: space-between; margin-top: 10px;
      padding-top: 10px; border-top: 1px solid #4A453D; font-size: 14px;
    }
    .strong-light { color: #F6F4EE; font-weight: 600; }
    .note { font-size: 11px; color: #9B958A; margin: 10px 0 0; line-height: 1.4; }
    .mono { font-family: var(--mono); }
    .strong { font-weight: 700; }

    .due { color: var(--ink-soft); font-weight: 400; font-size: 11px; }

    .empty { font-size: 14px; text-align: center; color: var(--ink-soft); padding: 24px 0; }

    .empty.small { font-size: 11px; padding: 8px 0 0; margin: 0; }
    .next-btn { font-size: 12px; font-weight: 600; color: var(--stamp); text-decoration: underline; padding: 6px 0 0; }
    .next-box { margin-top: 8px; padding: 10px; border: 1px dashed var(--rule); border-radius: 8px; }
    .next-item { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; color: var(--ink-soft); margin-top: 6px; }
    .next-empty { font-size: 12px; color: var(--ink-soft); margin: 6px 0 0; }
    .export-btn { width: 100%; padding: 14px; border-radius: 10px; font-weight: 600; background: var(--stamp); color: var(--paper-raised); }
    .group .section-header { padding: 0 4px; }
    .card.bank { border-left: 6px solid; box-shadow: 0 2px 6px rgba(42, 38, 34, .08); }
    .detail-list { display: flex; flex-direction: column; gap: 12px; margin-top: 12px; }
    .dotted { display: flex; align-items: baseline; gap: 8px; }
    .dotted .mono { color: var(--ink); font-weight: 500; }
    .dotted.total .mono { font-size: 15px; }
    .dots { flex: 1; border-bottom: 1px dotted var(--rule); margin-bottom: 3px; }
    .progress { height: 6px; border-radius: 999px; overflow: hidden; background: var(--rule); margin-top: 6px; }
    .progress-fill { height: 100%; border-radius: 999px; }
    .progress-note { font-size: 11px; margin-top: 2px; }
  `],
})
export class ResumoComponent {
  fmtBRL = fmtBRL;
  colorFor = colorFor;

  cardHidden = signal(false);
  cardCollapsed = signal(false);
  openNext = signal<string | null>(null);

  constructor(public data: DataService) {}

  // Mês no formato yyyy-mm, no horário local. offset 0 = atual, 1 = próximo.
  private month(offset: number): string {
    const now = new Date();
    const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  monthName(offset: number): string {
    return new Date(this.month(offset) + '-01T00:00:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  }

  items(card: string, offset: number) {
    const month = this.month(offset);
    return this.data.transactions().filter((t) => t.card === card && t.date.startsWith(month));
  }

  invoice(card: string, offset: number): number {
    return this.items(card, offset).reduce((s, t) => s + t.amount, 0);
  }

  // Ocupa o limite: fatura atual + parcelas futuras (meses anteriores são considerados pagos).
  openTotal(card: string): number {
    const month = this.month(0);
    return this.data.transactions()
      .filter((t) => t.card === card && t.date.slice(0, 7) >= month)
      .reduce((s, t) => s + t.amount, 0);
  }

  totalInvoices(): number {
    return this.data.byCard().reduce((s, c) => s + this.invoice(c.name, 0), 0);
  }

  toggleNext(card: string): void {
    this.openNext.set(this.openNext() === card ? null : card);
  }

  // Um bloco por cartão (ou Pix) e por mês, com cada gasto e o total.
  private invoiceDetails(money: (n: number) => string, text: (v: string) => string): string[][] {
    const groups = new Map<string, ReturnType<DataService['transactions']>>();
    const sorted = [...this.data.transactions()].sort(
      (a, b) => a.card.localeCompare(b.card) || a.date.localeCompare(b.date)
    );
    for (const t of sorted) {
      const key = `${t.card}|${t.date.slice(0, 7)}`;
      groups.set(key, [...(groups.get(key) ?? []), t]);
    }
    return [...groups.values()].flatMap((list) => {
      const month = new Date(list[0].date.slice(0, 7) + '-01T00:00:00')
        .toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
      const title = list[0].card === 'Pix' ? `Pix - ${month}` : `${list[0].card} - fatura de ${month}`;
      return [
        [],
        [text(title)],
        ['Data', 'Descrição', 'Valor'],
        ...list.map((t) => [t.date.split('-').reverse().join('/'), text(t.desc), money(t.amount)]),
        ['', 'TOTAL', money(list.reduce((sum, t) => sum + t.amount, 0))],
      ];
    });
  }

  // CSV no padrão do Excel em português: separador ";" e vírgula decimal.
  exportCsv(): void {
    const money = (n: number) => n.toFixed(2).replace('.', ',');
    // Aspas protegem o separador; o apóstrofo impede que um texto vire fórmula.
    const text = (v: string) => `"${(/^[=+\-@]/.test(v) ? "'" + v : v).replace(/"/g, '""')}"`;
    const cards = this.data.byCard();
    const rows: string[][] = [
      ['RESUMO POR CARTÃO'],
      ['Cartão', 'Vencimento (dia)', 'Limite', `Fatura ${this.monthName(0)}`, `Fatura ${this.monthName(1)}`, 'Disponível'],
      ...cards.map((c) => [
        text(c.name),
        String(c.dueDay ?? ''),
        money(c.limit),
        money(this.invoice(c.name, 0)),
        money(this.invoice(c.name, 1)),
        money(this.availLimit(this.openTotal(c.name), c.limit)),
      ]),
      [],
      ['DETALHAMENTO DAS FATURAS'],
      ...this.invoiceDetails(money, text),
    ];
    const csv = '\uFEFF' + rows.map((r) => r.join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `resumo-contas-${this.month(0)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  pct(value: number, max: number): number {
    return max > 0 ? Math.min(100, (value / max) * 100) : 0;
  }

  availLimit(total: number, limit: number): number {
    return Math.max(0, limit - total);
  }
}