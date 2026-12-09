import { Component, effect, signal, untracked } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DataService, Movimento } from '../../services/data.service';
import { addMonthKey, currentMonth, fmtBRL, monthLabel, todayISO } from '../../models';

@Component({
  selector: 'app-carteira',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="stack">
      <!-- SALDO -->
      <div class="card dark">
        <div class="label light">Saldo em conta</div>
        <ng-container *ngIf="data.saldo() !== null; else noBalance">
          <div class="balance mono" [class.neg]="data.saldo()! < 0">{{ money(data.saldo()!) }}</div>
          <p class="note">Conta a partir de {{ fmtDate(data.walletStart()!) }}. Pix e faturas pagas saem daqui.</p>
          <details class="fix">
            <summary>Corrigir saldo</summary>
            <p class="note">Digite quanto realmente tem na conta agora. O app ajusta o saldo inicial.</p>
            <div class="row">
              <span class="prefix light">R$</span>
              <input class="line-input dark-input" inputmode="decimal" [(ngModel)]="fixStr" placeholder="saldo real" />
              <button class="btn small" (click)="fixBalance()">Corrigir</button>
            </div>
          </details>
        </ng-container>
        <ng-template #noBalance>
          <p class="note">Informe quanto você tem na conta hoje. Daqui para a frente, cada Pix lançado desconta desse saldo.</p>
          <div class="row">
            <span class="prefix light">R$</span>
            <input class="line-input dark-input" inputmode="decimal" [(ngModel)]="initStr" placeholder="saldo atual" />
          </div>
          <div class="row">
            <input class="line-input dark-input" type="date" [(ngModel)]="initDate" />
            <button class="btn small" (click)="saveInitial()">Definir saldo</button>
          </div>
        </ng-template>
      </div>

      <!-- SALARIO -->
      <div class="card">
        <div class="label">Salário do mês</div>
        <div class="month-nav">
          <button class="nav-arrow" (click)="shiftSalary(-1)" aria-label="Mês anterior">‹</button>
          <span class="month-name">{{ monthLabel(salMonth()) }}</span>
          <button class="nav-arrow" (click)="shiftSalary(1)" aria-label="Próximo mês">›</button>
        </div>
        <p class="sublabel">{{ salaryStatus() }}</p>
        <div class="row">
          <span class="prefix">R$</span>
          <input class="line-input" inputmode="decimal" [(ngModel)]="salStr" placeholder="valor do salário" />
        </div>
        <div class="row">
          <label class="mini">Recebido em</label>
          <input class="line-input" type="date" [(ngModel)]="salDate" />
          <button class="btn small" (click)="saveSalary()">Salvar</button>
        </div>
        <p class="sublabel" style="margin-top: 8px">O salário entra no saldo na data do recebimento (só conta se for depois da data do saldo inicial) e é comparado com as despesas do mês (cartões e contas).</p>
      </div>

      <!-- OUTRAS ENTRADAS -->
      <div class="card">
        <div class="label">Nova entrada</div>
        <div class="row">
          <input class="line-input" [(ngModel)]="entryDesc" placeholder="descrição (pix recebido, freela…)" />
        </div>
        <div class="row">
          <span class="prefix">R$</span>
          <input class="line-input" inputmode="decimal" [(ngModel)]="entryStr" placeholder="valor" />
          <input class="line-input" type="date" [(ngModel)]="entryDate" />
          <button class="btn small" (click)="saveEntry()">Adicionar</button>
        </div>
      </div>

      <!-- ALERTA -->
      <div class="card">
        <div class="label">Alerta de fatura alta</div>
        <p class="sublabel">Avisa no Resumo quando as despesas do mês (cartões e contas) chegam a esta parte do salário.</p>
        <div class="row">
          <label class="mini">Amarelo</label>
          <input class="num-input" type="number" min="1" max="99" [(ngModel)]="warnStr" />
          <span class="prefix">%</span>
          <label class="mini">Vermelho</label>
          <input class="num-input" type="number" min="2" max="100" [(ngModel)]="alertStr" />
          <span class="prefix">%</span>
          <button class="btn small" (click)="saveSettings()">Salvar</button>
        </div>
      </div>

      <!-- EXTRATO -->
      <div class="card">
        <div class="label">Extrato</div>
        <p class="empty" *ngIf="!data.movements().length">Nada por aqui ainda. Defina o saldo para começar.</p>
        <div class="mv" *ngFor="let m of data.movements()">
          <div class="mv-info">
            <div class="mv-label">{{ m.label }}</div>
            <div class="mv-meta">{{ fmtDate(m.date) }}<ng-container *ngIf="m.future"> · previsto</ng-container></div>
          </div>
          <div class="mv-amount mono" [class.pos]="m.amount > 0" [class.neg]="m.amount < 0">
            {{ m.amount > 0 ? '+ ' : '− ' }}{{ money(abs(m.amount)) }}
          </div>
          <button class="trash" *ngIf="canDelete(m)" (click)="remove(m)" aria-label="Apagar">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/></svg>
          </button>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .stack { display: flex; flex-direction: column; gap: 16px; }
    .card { background: var(--paper-raised); border: 1px solid var(--rule); border-radius: 10px; padding: 16px; }
    .card.dark { background: var(--ink); border-color: var(--ink); }
    .label { font-size: 11px; text-transform: uppercase; letter-spacing: .06em; color: var(--ink-soft); margin-bottom: 8px; }
    .label.light { color: #C9C4B8; }
    .light { color: #C9C4B8; }
    .mono { font-family: var(--mono); }
    .balance { font-size: 32px; font-weight: 700; color: #8FD1B5; }
    .balance.neg { color: #E39C93; }
    .note { font-size: 12px; color: #9B958A; margin: 8px 0 0; line-height: 1.4; }
    .sublabel { font-size: 12px; color: var(--ink-soft); margin: 4px 0 8px; line-height: 1.4; }
    .row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 10px; }
    .prefix { font-size: 13px; color: var(--ink-soft); flex-shrink: 0; }
    .mini { font-size: 11px; color: var(--ink-soft); flex-shrink: 0; }
    .line-input[type=date] { flex: 1 1 130px; }
    .line-input {
      flex: 1; min-width: 0; background: transparent; border: none; border-bottom: 1px solid var(--rule);
      outline: none; font-size: 14px; padding-bottom: 4px; color: var(--ink);
    }
    .dark-input { color: #F6F4EE; border-bottom-color: #4A453D; color-scheme: dark; }
    .num-input {
      width: 44px; background: transparent; border: none; border-bottom: 1px solid var(--rule);
      outline: none; text-align: right; font-size: 14px; color: var(--ink); font-family: var(--mono);
    }
    .btn { background: var(--stamp); color: var(--paper-raised); border-radius: 8px; font-weight: 600; flex-shrink: 0; }
    .btn.small { padding: 7px 12px; font-size: 13px; }
    .fix { margin-top: 12px; }
    .fix summary { font-size: 12px; color: #C9C4B8; cursor: pointer; text-decoration: underline; }
    .month-nav { display: flex; align-items: center; justify-content: space-between; }
    .month-name { font-weight: 700; color: var(--ink); display: inline-block; }
    .month-name::first-letter { text-transform: uppercase; }
    .nav-arrow { font-size: 24px; line-height: 1; padding: 2px 14px; color: var(--ink-soft); }
    .empty { font-size: 13px; color: var(--ink-soft); padding: 8px 0; }
    .mv { display: flex; align-items: center; gap: 10px; padding: 10px 0; border-top: 1px solid var(--rule); }
    .mv-info { flex: 1; min-width: 0; }
    .mv-label { font-size: 14px; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .mv-meta { font-size: 11px; color: var(--ink-soft); }
    .mv-amount { font-size: 14px; font-weight: 600; flex-shrink: 0; }
    .mv-amount.pos { color: var(--good); }
    .mv-amount.neg { color: var(--stamp); }
    .trash { color: var(--ink-soft); flex-shrink: 0; }
  `],
})
export class CarteiraComponent {
  monthLabel = monthLabel;
  salMonth = signal(currentMonth());

  initStr = '';
  initDate = todayISO();
  fixStr = '';
  salStr = '';
  salDate = '';
  entryDesc = '';
  entryStr = '';
  entryDate = todayISO();
  warnStr = '';
  alertStr = '';

  constructor(public data: DataService) {
    // Preenche o formulário do salário quando o mês muda ou os dados chegam.
    effect(() => {
      const m = this.salMonth();
      this.data.entries();
      untracked(() => this.fillSalary(m));
    });
    effect(() => {
      const s = this.data.settings();
      untracked(() => {
        this.warnStr = String(s.warnPct);
        this.alertStr = String(s.alertPct);
      });
    });
  }

  money = (n: number) => fmtBRL(n);
  abs = (n: number) => Math.abs(n);
  fmtDate = (iso: string) => iso.split('-').reverse().join('/');

  private num(v: string): number {
    return Number(String(v).replace(/\./g, '').replace(',', '.')) || 0;
  }

  // Aceita "1.234,56" e "1234.56".
  private parse(v: string): number {
    const t = String(v).trim();
    return /,/.test(t) ? this.num(t) : Number(t) || 0;
  }

  private fillSalary(m: string): void {
    const exact = this.data.salaryEntry(m);
    const ref = this.data.salaryFor(m);
    this.salStr = exact ? String(exact.amount) : ref ? String(ref.amount) : '';
    this.salDate = exact ? exact.date : `${m}-05`;
  }

  salaryStatus(): string {
    const m = this.salMonth();
    const exact = this.data.salaryEntry(m);
    if (exact) return `Salário informado: ${fmtBRL(exact.amount)}.`;
    const ref = this.data.salaryFor(m);
    return ref
      ? `Ainda não informado. Sugestão: ${fmtBRL(ref.amount)}, do mês anterior. Salve para confirmar.`
      : 'Ainda não informado.';
  }

  shiftSalary(n: number): void {
    this.salMonth.set(addMonthKey(this.salMonth(), n));
  }

  async saveInitial(): Promise<void> {
    const v = this.parse(this.initStr);
    if (!this.initStr.trim() || !this.initDate) return alert('Informe o saldo e a data.');
    if (!(await this.data.setInitialBalance(v, this.initDate))) alert('Não foi possível salvar. Rodou o arquivo supabase-carteira.sql no Supabase?');
    else this.initStr = '';
  }

  async fixBalance(): Promise<void> {
    if (!this.fixStr.trim()) return;
    const target = this.parse(this.fixStr);
    const current = this.data.saldo() ?? 0;
    const initial = this.data.entries().find((e) => e.kind === 'saldo_inicial')!;
    const ok = await this.data.updateEntry(initial.id, { amount: initial.amount + (target - current), date: initial.date });
    if (!ok) alert('Não foi possível corrigir.');
    else this.fixStr = '';
  }

  async saveSalary(): Promise<void> {
    const v = this.parse(this.salStr);
    if (!(v > 0) || !this.salDate) return alert('Informe o valor e a data de recebimento.');
    if (!this.salDate.startsWith(this.salMonth())) return alert('A data de recebimento precisa estar no mês escolhido.');
    if (!(await this.data.saveSalary(this.salMonth(), v, this.salDate))) alert('Não foi possível salvar. Rodou o arquivo supabase-carteira.sql no Supabase?');
  }

  async saveEntry(): Promise<void> {
    const v = this.parse(this.entryStr);
    if (!this.entryDesc.trim() || !(v > 0) || !this.entryDate) return alert('Informe descrição, valor e data.');
    if (await this.data.addEntry(this.entryDesc, v, this.entryDate)) {
      this.entryDesc = '';
      this.entryStr = '';
    } else alert('Não foi possível salvar.');
  }

  async saveSettings(): Promise<void> {
    const warn = Math.floor(Number(this.warnStr));
    const alertPct = Math.floor(Number(this.alertStr));
    if (!(warn >= 1 && alertPct <= 100 && warn < alertPct)) return alert('Use valores entre 1 e 100, com o amarelo menor que o vermelho.');
    if (!(await this.data.saveSettings({ warnPct: warn, alertPct }))) alert('Não foi possível salvar. Rodou o arquivo supabase-carteira.sql no Supabase?');
  }

  canDelete(m: Movimento): boolean {
    if (m.type !== 'entrada') return false;
    return this.data.entries().find((e) => e.id === m.entryId)?.kind !== 'saldo_inicial';
  }

  remove(m: Movimento): void {
    if (!confirm(`Apagar "${m.label}"?`)) return;
    this.data.deleteEntry(m.entryId!);
  }
}
