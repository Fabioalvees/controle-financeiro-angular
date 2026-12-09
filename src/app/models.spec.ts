import { describe, expect, it } from 'vitest';
import {
  addMonthKey,
  addMonths,
  closingMonthOf,
  dueMonthOf,
  isMissingColumnError,
  parseBRL,
  splitAmount,
} from './models';

describe('parseBRL', () => {
  it('aceita os formatos digitados no Brasil', () => {
    expect(parseBRL('1.234,56')).toBe(1234.56);
    expect(parseBRL('1234,56')).toBe(1234.56);
    expect(parseBRL('1234.56')).toBe(1234.56);
    expect(parseBRL('1.234')).toBe(1234);
    expect(parseBRL('R$ 1.234,56')).toBe(1234.56);
    expect(parseBRL('0,90')).toBe(0.9);
    expect(parseBRL(42.5)).toBe(42.5);
  });

  it('entrada inválida ou vazia vira 0', () => {
    expect(parseBRL('')).toBe(0);
    expect(parseBRL(null)).toBe(0);
    expect(parseBRL(undefined)).toBe(0);
    expect(parseBRL('abc')).toBe(0);
    expect(parseBRL('1,2,3')).toBe(0);
  });
});

describe('splitAmount', () => {
  it('divide sem perder centavos', () => {
    expect(splitAmount(100, 3)).toEqual([33.34, 33.33, 33.33]);
    expect(splitAmount(99.99, 2)).toEqual([50, 49.99]);
    const parts = splitAmount(1234.56, 12);
    expect(parts).toHaveLength(12);
    expect(Math.round(parts.reduce((s, v) => s + v, 0) * 100)).toBe(123456);
  });
});

describe('meses e fatura', () => {
  it('addMonthKey atravessa o ano', () => {
    expect(addMonthKey('2026-12', 1)).toBe('2027-01');
    expect(addMonthKey('2026-01', -1)).toBe('2025-12');
  });

  it('addMonths usa o último dia quando o dia não existe', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-01-15', 2)).toBe('2026-03-15');
  });

  it('compra depois do fechamento cai na fatura seguinte', () => {
    expect(closingMonthOf(10, '2026-03-10')).toBe('2026-03');
    expect(closingMonthOf(10, '2026-03-11')).toBe('2026-04');
    expect(closingMonthOf(null, '2026-03-11')).toBe('2026-03');
  });

  it('vencimento antes do fechamento vence no mês seguinte', () => {
    const card = { closingDay: 25, dueDay: 5 };
    expect(dueMonthOf(card, '2026-03-20')).toBe('2026-04');
    expect(dueMonthOf(card, '2026-03-26')).toBe('2026-05');
    expect(dueMonthOf({ closingDay: 10, dueDay: 17 }, '2026-03-05')).toBe('2026-03');
    expect(dueMonthOf(undefined, '2026-03-05')).toBe('2026-03');
  });
});

describe('isMissingColumnError', () => {
  it('reconhece a ausência das colunas da migração', () => {
    expect(isMissingColumnError({ code: 'PGRST204', message: 'x' })).toBe(true);
    expect(
      isMissingColumnError({ message: "Could not find the 'group_id' column in the schema cache" })
    ).toBe(true);
    expect(isMissingColumnError({ code: '23505', message: 'duplicate key' })).toBe(false);
    expect(isMissingColumnError(null)).toBe(false);
  });
});
