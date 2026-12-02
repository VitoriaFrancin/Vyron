import { addDays, type CivilDate, civilFromIso, compareCivil, daysInMonth } from '../planner/time.ts';

/**
 * Datas mensais num dia fixo entre duas datas (inclusive). Dia maior que o mês cai no último dia
 * (ex.: dia 31 → 28/02), que é como salários e boletos funcionam — diferente da RRULE, que pularia o mês.
 */
export function monthlyDates(dayOfMonth: number, from: CivilDate, to: CivilDate, start?: CivilDate, end?: CivilDate | null): CivilDate[] {
  const out: CivilDate[] = [];
  let y = from.year;
  let m = from.month;
  for (let i = 0; i < 1200; i++) {
    const d = { year: y, month: m, day: Math.min(dayOfMonth, daysInMonth(y, m)) };
    if (compareCivil(d, to) > 0) break;
    const afterStart = !start || compareCivil(d, start) >= 0;
    const beforeEnd = !end || compareCivil(d, end) <= 0;
    if (compareCivil(d, from) >= 0 && afterStart && beforeEnd) out.push(d);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}

export type RecurringRuleTiming = { day_of_month: number; start_date: string; end_date: string | null; generated_until: string | null };

/** Datas ainda não geradas de uma recorrência, do início (ou do dia seguinte ao último gerado) até `until`, inclusive. */
export function pendingRecurrenceDates(rule: RecurringRuleTiming, until: CivilDate): CivilDate[] {
  const start = civilFromIso(rule.start_date);
  const end = rule.end_date ? civilFromIso(rule.end_date) : null;
  const from = rule.generated_until ? addDays(civilFromIso(rule.generated_until), 1) : start;
  const to = end && compareCivil(end, until) < 0 ? end : until;
  if (compareCivil(from, to) > 0) return [];
  return monthlyDates(rule.day_of_month, from, to, start, end);
}
