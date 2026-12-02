import { splitInstallments } from '../money/money.ts';
import { type CivilDate, civilToIso, compareCivil, daysInMonth } from '../planner/time.ts';

export type CardCycle = { closingDay: number; dueDay: number };
export type Statement = { closing: CivilDate; due: CivilDate; key: string }; // key = AAAA-MM do vencimento

const clampDay = (year: number, month: number, day: number): CivilDate => ({ year, month, day: Math.min(day, daysInMonth(year, month)) });
const addMonths = (year: number, month: number, n: number) => {
  const m0 = month - 1 + n;
  return { year: year + Math.floor(m0 / 12), month: (((m0 % 12) + 12) % 12) + 1 };
};

/** Fatura que vence no mês/ano informado (key AAAA-MM). */
export function statementByKey(cycle: CardCycle, key: string): Statement {
  const [y, m] = key.split('-').map(Number) as [number, number];
  const due = clampDay(y, m, cycle.dueDay);
  // Fecha no mesmo mês do vencimento se o fechamento é antes do vencimento; senão, no mês anterior.
  const closingYm = cycle.closingDay < cycle.dueDay ? { year: y, month: m } : addMonths(y, m, -1);
  return { closing: clampDay(closingYm.year, closingYm.month, cycle.closingDay), due, key };
}

/**
 * Em qual fatura cai uma compra. Regra usada pela maioria dos bancos brasileiros:
 * compras ATÉ a véspera do fechamento entram na fatura que fecha; a partir do dia do fechamento, na seguinte.
 */
export function statementFor(cycle: CardCycle, purchase: CivilDate): Statement {
  for (const n of [0, 1, 2]) {
    const ym = addMonths(purchase.year, purchase.month, n);
    const candidate = statementByKey(cycle, `${ym.year}-${String(ym.month).padStart(2, '0')}`);
    if (compareCivil(purchase, candidate.closing) < 0) return candidate;
  }
  throw new RangeError('Ciclo de cartão inválido');
}

/** Melhor dia de compra: o próprio dia do fechamento (a compra vai para a fatura seguinte, ~40 dias de prazo). */
export const bestPurchaseDay = (cycle: CardCycle) => cycle.closingDay;

/** Parcelas de uma compra: valor de cada uma e a fatura (AAAA-MM) em que cai. */
export function installmentSchedule(cycle: CardCycle, purchase: CivilDate, totalCents: number, count: number): { n: number; cents: number; statement: string }[] {
  const first = statementFor(cycle, purchase);
  const [y, m] = first.key.split('-').map(Number) as [number, number];
  return splitInstallments(totalCents, count).map((cents, i) => {
    const ym = addMonths(y, m, i);
    return { n: i + 1, cents, statement: `${ym.year}-${String(ym.month).padStart(2, '0')}` };
  });
}

export const statementLabel = (s: Statement) => `vence ${String(s.due.day).padStart(2, '0')}/${String(s.due.month).padStart(2, '0')} · fecha ${civilToIso(s.closing).slice(8, 10)}/${civilToIso(s.closing).slice(5, 7)}`;

/** Linhas de uma compra parcelada: cada parcela com valor, fatura e data (mesmo dia da compra nos meses seguintes). */
export function installmentRows(cycle: CardCycle, purchase: CivilDate, totalCents: number, count: number) {
  return installmentSchedule(cycle, purchase, totalCents, count).map((p, i) => {
    const ym = addMonths(purchase.year, purchase.month, i);
    return { ...p, date: civilToIso(clampDay(ym.year, ym.month, purchase.day)) };
  });
}
