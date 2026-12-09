import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DataService } from '../../services/data.service';
import { parseBRL } from '../../models';

@Component({
  selector: 'app-categorias',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="stack">
      <div class="card">
        <div class="label">Cartões de crédito</div>
        <p class="sublabel">Compras feitas depois do dia de fechamento entram na fatura do mês seguinte. Pix é sempre uma opção fixa e não precisa ser cadastrado aqui.</p>

        <div class="new-box">
          <input class="line-input" [(ngModel)]="newCard" placeholder="novo cartão" />
          <div class="fields">
            <label class="field"><span>Limite R$</span><input class="line-input" inputmode="decimal" [(ngModel)]="newCardLimit" placeholder="0" /></label>
            <label class="field"><span>Fecha dia</span><input class="line-input" type="number" min="1" max="31" [(ngModel)]="newCardClosingDay" placeholder="—" /></label>
            <label class="field"><span>Vence dia</span><input class="line-input" type="number" min="1" max="31" [(ngModel)]="newCardDueDay" placeholder="—" /></label>
            <button class="add-btn" (click)="addCard()" aria-label="Adicionar cartão">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>
            </button>
          </div>
        </div>

        <div class="bank" *ngFor="let c of data.cards()">
          <div class="bank-head">
            <svg class="card-icon" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="var(--ink-soft)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="4" width="22" height="16" rx="2"/><path d="M1 10h22"/></svg>
            <span class="name">{{ c.name }}</span>
            <button class="trash" (click)="removeCard(c.name)" aria-label="Remover cartão">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/></svg>
            </button>
          </div>
          <div class="fields">
            <label class="field"><span>Limite R$</span>
              <input class="line-input" inputmode="decimal" [ngModel]="c.limit || ''" (ngModelChange)="data.updateCardLimit(c.name, toNum($event))" placeholder="0" />
            </label>
            <label class="field"><span>Fecha dia</span>
              <input class="line-input" type="number" min="1" max="31" [ngModel]="c.closingDay || ''" (ngModelChange)="data.updateCardClosingDay(c.name, toIntOrNull($event))" placeholder="—" />
            </label>
            <label class="field"><span>Vence dia</span>
              <input class="line-input" type="number" min="1" max="31" [ngModel]="c.dueDay || ''" (ngModelChange)="data.updateCardDueDay(c.name, toIntOrNull($event))" placeholder="—" />
            </label>
          </div>
        </div>
        <p class="empty" *ngIf="!data.cards().length">Nenhum cartão de crédito ainda.</p>
      </div>
    </div>
  `,
  styles: [`
    .stack { display: flex; flex-direction: column; gap: 16px; }
    .card { background: var(--paper-raised); border: 1px solid var(--rule); border-radius: 10px; padding: 16px; }
    .label { font-size: 11px; text-transform: uppercase; letter-spacing: .06em; color: var(--ink-soft); margin-bottom: 8px; }
    .sublabel { font-size: 12px; color: var(--ink-soft); margin: 0 0 12px; line-height: 1.4; }
    .new-box { padding-bottom: 12px; }
    .bank { padding: 12px 0; border-top: 1px solid var(--rule); }
    .bank-head { display: flex; align-items: center; gap: 8px; }
    .fields { display: flex; align-items: flex-end; gap: 10px; margin-top: 8px; }
    .field { display: flex; flex-direction: column; flex: 1; min-width: 0; font-size: 10px; text-transform: uppercase; letter-spacing: .04em; color: var(--ink-soft); }
    .field .line-input { font-size: 14px; text-transform: none; letter-spacing: 0; margin-top: 2px; }
    .card-icon { flex-shrink: 0; }
    .name { flex: 1; font-size: 14px; font-weight: 600; color: var(--ink); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .trash { color: var(--ink-soft); flex-shrink: 0; }
    .empty { font-size: 13px; color: var(--ink-soft); padding: 8px 0; }
    .line-input {
      width: 100%; min-width: 0; background: transparent; border: none; border-bottom: 1px solid var(--rule);
      outline: none; font-size: 14px; padding-bottom: 4px; color: var(--ink);
    }
    .add-btn {
      background: var(--stamp); color: var(--paper-raised); border-radius: 999px;
      padding: 6px; display: flex; align-items: center; justify-content: center; flex-shrink: 0;
    }
  `],
})
export class CategoriasComponent {
  newCard = '';
  newCardLimit = '';
  newCardDueDay = '';
  newCardClosingDay = '';

  constructor(public data: DataService) {}

  toNum(v: string): number {
    return parseBRL(v);
  }
  toIntOrNull(v: string): number | null {
    const n = parseInt(String(v), 10);
    return Number.isFinite(n) && n >= 1 && n <= 31 ? n : null;
  }

  async addCard(): Promise<void> {
    if (!this.newCard.trim()) return;
    const ok = await this.data.addCard(this.newCard, this.toNum(this.newCardLimit), this.toIntOrNull(this.newCardDueDay), this.toIntOrNull(this.newCardClosingDay));
    if (!ok) return;
    this.newCard = '';
    this.newCardLimit = '';
    this.newCardDueDay = '';
    this.newCardClosingDay = '';
  }

  removeCard(name: string): void {
    const aviso = this.data.isCardInUse(name) ? ' Ele tem lançamentos, que ficam no histórico.' : '';
    if (!confirm(`Remover o cartão "${name}"?${aviso}`)) return;
    this.data.removeCard(name);
  }
}