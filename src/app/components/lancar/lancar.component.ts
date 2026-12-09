import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DataService } from '../../services/data.service';
import { CATEGORIAS_CONTA, CONTA, CategoriaConta, addMonths, currentMonth, fmtBRL, labelConta, monthLabel, splitAmount, todayISO } from '../../models';

@Component({
  selector: 'app-lancar',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="stack">
      <div class="card">
        <label class="label">{{ card === CONTA ? 'Valor da conta' : 'Valor total' }}</label>
        <div class="amount-row">
          <span class="prefix">R$</span>
          <input
            class="amount-input"
            inputmode="decimal"
            placeholder="0,00"
            [(ngModel)]="amountStr"
          />
        </div>
      </div>

      <div class="card">
        <label class="label">{{ card === CONTA ? 'Descrição (opcional)' : 'Descrição' }}</label>
        <input
          class="line-input"
          placeholder="ex: roupa infantil, ifood, gasolina…"
          [(ngModel)]="desc"
        />
      </div>

      <div class="card">
        <label class="label">Cartão / forma</label>
        <div class="chips">
          <button
            class="chip"
            [class.active]="card === 'Pix'"
            [style.background]="card === 'Pix' ? 'var(--good)' : 'transparent'"
            [style.borderColor]="card === 'Pix' ? 'var(--good)' : 'var(--rule)'"
            [style.color]="card === 'Pix' ? 'var(--paper-raised)' : 'var(--ink-soft)'"
            (click)="card = 'Pix'"
          >
            Pix
          </button>
          <button
            *ngFor="let c of data.cards()"
            class="chip"
            [class.active]="card === c.name"
            [style.background]="card === c.name ? 'var(--ink)' : 'transparent'"
            [style.borderColor]="card === c.name ? 'var(--ink)' : 'var(--rule)'"
            [style.color]="card === c.name ? 'var(--paper-raised)' : 'var(--ink-soft)'"
            (click)="card = c.name"
          >
            {{ c.name }}
          </button>
          <button
            class="chip"
            [style.background]="card === CONTA ? 'var(--stamp)' : 'transparent'"
            [style.borderColor]="card === CONTA ? 'var(--stamp)' : 'var(--rule)'"
            [style.color]="card === CONTA ? 'var(--paper-raised)' : 'var(--ink-soft)'"
            (click)="card = CONTA"
          >
            Conta do mês
          </button>
        </div>
        <p class="hint" *ngIf="card === CONTA">Água, luz, investimentos… pagos no fim do mês, junto com as faturas.</p>
      </div>

      <div class="card" *ngIf="card === CONTA">
        <label class="label">Tipo de conta</label>
        <div class="chips">
          <button
            *ngFor="let c of tipos"
            class="chip"
            [style.background]="contaCat === c.id ? 'var(--ink)' : 'transparent'"
            [style.borderColor]="contaCat === c.id ? 'var(--ink)' : 'var(--rule)'"
            [style.color]="contaCat === c.id ? 'var(--paper-raised)' : 'var(--ink-soft)'"
            (click)="contaCat = c.id"
          >{{ c.label }}</button>
        </div>
      </div>

      <div class="card two-col" *ngIf="card === CONTA">
        <div>
          <label class="label">Mês</label>
          <input class="line-input" type="month" [(ngModel)]="contaMonth" />
        </div>
        <div>
          <label class="label">Repetir por (meses)</label>
          <input class="line-input" type="number" min="1" max="60" [(ngModel)]="contaRepeat" />
        </div>
      </div>

      <div class="card two-col" *ngIf="card !== CONTA">
        <div *ngIf="card !== 'Pix'">
          <label class="label">Parcelas</label>
          <input class="line-input" type="number" min="1" max="48" [(ngModel)]="installments" />
        </div>
        <div>
          <label class="label">{{ parcels() > 1 ? 'Data da 1ª parcela' : 'Data' }}</label>
          <input class="line-input" type="date" [(ngModel)]="date" />
        </div>
      </div>

      <p class="hint" *ngIf="isValid()">{{ info() }}</p>

      <button class="submit" [disabled]="!isValid() || saving" (click)="submit()">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>
        {{ card === CONTA ? 'Lançar conta do mês' : 'Lançar gasto' }}
      </button>
    </div>
  `,
  styles: [`
    .stack { display: flex; flex-direction: column; gap: 16px; }
    .card { background: var(--paper-raised); border: 1px solid var(--rule); border-radius: 10px; padding: 16px; }
    .label { font-size: 11px; text-transform: uppercase; letter-spacing: .06em; color: var(--ink-soft); }
    .amount-row { display: flex; align-items: baseline; gap: 4px; margin-top: 4px; }
    .prefix { color: var(--ink-soft); font-size: 20px; font-family: var(--mono); }
    .amount-input {
      width: 100%; background: transparent; border: none; outline: none;
      font-size: 36px; font-weight: 700; color: var(--ink); font-family: var(--mono);
    }
    .line-input {
      width: 100%; background: transparent; border: none; border-bottom: 1px solid var(--rule);
      outline: none; margin-top: 4px; padding-bottom: 4px; font-size: 16px; color: var(--ink);
    }
    .chips { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
    .hint { font-size: 13px; color: var(--ink-soft); margin-top: 8px; }
    .chip {
      padding: 6px 12px; border-radius: 999px; font-size: 14px; white-space: nowrap;
      border: 1px solid var(--rule); background: transparent; color: var(--ink-soft);
      transition: background .15s, color .15s, border-color .15s;
    }
    .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
    .submit {
      width: 100%; padding: 14px; border-radius: 10px; font-weight: 600;
      display: flex; align-items: center; justify-content: center; gap: 8px;
      background: var(--stamp); color: var(--paper-raised);
    }
    .submit:disabled { background: var(--rule); color: var(--ink-soft); cursor: not-allowed; }
  `],
})
export class LancarComponent {
  amountStr = '';
  desc = '';
  card = 'Pix';
  installments = 1;
  date = todayISO();
  saving = false;
  CONTA = CONTA;
  tipos = CATEGORIAS_CONTA;
  contaCat: CategoriaConta = 'agua';
  contaMonth = currentMonth();
  contaRepeat = 1;

  constructor(public data: DataService) {}

  private amount(): number {
    return Number(this.amountStr.replace(',', '.'));
  }

  parcels(): number {
    if (this.card === 'Pix') return 1;
    return Math.min(48, Math.max(1, Math.floor(Number(this.installments) || 1)));
  }

  preview(): string {
    const n = this.parcels();
    const values = splitAmount(this.amount(), n);
    const fmtDate = (iso: string) => iso.split('-').reverse().join('/');
    const first = values[0] !== values[1] ? ` (1ª de ${fmtBRL(values[0])})` : '';
    return `${n}x de ${fmtBRL(values[1])}${first}, de ${fmtDate(this.date)} a ${fmtDate(addMonths(this.date, n - 1))}`;
  }

  // Explica onde o gasto vai cair: no saldo (Pix) ou em qual fatura.
  info(): string {
    if (this.card === CONTA) {
      const n = Math.max(1, Math.floor(Number(this.contaRepeat) || 1));
      return `${this.desc.trim() || labelConta(this.contaCat)}: ${fmtBRL(this.amount())} em ${monthLabel(this.contaMonth)}${n === 2 ? ' e no mês seguinte' : n > 2 ? ` e nos próximos ${n - 1} meses` : ''}. Entra no total de despesas do mês.`;
    }
    if (this.card === 'Pix') {
      return this.data.saldo() === null
        ? 'Pix desconta do saldo da carteira. Defina o saldo na aba Carteira.'
        : `Pix: desconta ${fmtBRL(this.amount())} do saldo da carteira.`;
    }
    const n = this.parcels();
    const due = monthLabel(this.data.dueMonthFor(this.card, this.date));
    return n > 1 ? `Primeira parcela na fatura de ${due}. ${this.preview()}` : `Entra na fatura de ${due}.`;
  }

  isValid(): boolean {
    if (this.card === CONTA) return this.amount() > 0 && !!this.contaMonth;
    return this.amount() > 0 && !!this.desc.trim() && !!this.card && !!this.date;
  }

  async submit(): Promise<void> {
    if (!this.isValid() || this.saving) return;
    this.saving = true;
    const ok = this.card === CONTA
      ? await this.data.addExpenses({
          desc: this.desc.trim() || labelConta(this.contaCat),
          amount: this.amount(),
          category: this.contaCat,
          month: this.contaMonth,
          repeat: Number(this.contaRepeat) || 1,
        })
      : await this.data.addTransaction({
      amount: this.amount(),
      desc: this.desc.trim(),
      category: '',
      card: this.card,
      installments: this.parcels(),
      date: this.date,
    });
    this.saving = false;
    if (!ok) {
      alert('Não foi possível salvar. Tente de novo.');
      return;
    }
    this.amountStr = '';
    this.desc = '';
    this.installments = 1;
    this.contaRepeat = 1;
  }
}
