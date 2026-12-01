import { type CivilDate, compareCivil, daysInMonth } from '../planner/time.ts';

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
