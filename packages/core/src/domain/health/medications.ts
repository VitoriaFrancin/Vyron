import { z } from 'zod';

import { addDays, type CivilDate, civilFromIso, civilToIso, compareCivil, fromLocal, toLocal, weekday } from '../planner/time.ts';

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Horário inválido');

export const medicationInputSchema = z
  .object({
    name: z.string().trim().min(1, 'Informe o nome').max(80),
    dose: z.string().trim().min(1, 'Informe a dose').max(80), // ex.: "1 comprimido de 500 mg"
    units_per_dose: z.number().positive().max(100), // quanto sai do estoque a cada dose
    times: z.array(time).min(1, 'Adicione pelo menos um horário').max(12),
    weekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7).nullable(), // null = todo dia
    start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
    stock_units: z.number().min(0).max(100000).nullable(), // null = não controla estoque
    refill_days: z.number().int().min(1).max(60),
  })
  .refine((m) => !m.end_date || m.end_date >= m.start_date, { message: 'Fim antes do início', path: ['end_date'] })
  .transform((m) => ({ ...m, times: [...new Set(m.times)].sort(), weekdays: m.weekdays && m.weekdays.length < 7 ? [...new Set(m.weekdays)].sort() : null }));
export type MedicationInput = z.infer<typeof medicationInputSchema>;

export type MedicationSchedule = { times: string[]; weekdays: number[] | null; start_date: string; end_date: string | null };
export type DoseSlot = { scheduledAt: Date; localDate: string; time: string };

const takesOn = (m: MedicationSchedule, d: CivilDate) =>
  compareCivil(d, civilFromIso(m.start_date)) >= 0 && (!m.end_date || compareCivil(d, civilFromIso(m.end_date)) <= 0) && (!m.weekdays || m.weekdays.includes(weekday(d)));

/** Doses programadas com horário em [from, to] (inclusive), no fuso da usuária. */
export function doseSlots(m: MedicationSchedule, from: Date, to: Date, timeZone: string): DoseSlot[] {
  const out: DoseSlot[] = [];
  const first = toLocal(from, timeZone);
  let day: CivilDate = { year: first.year, month: first.month, day: first.day };
  const last = toLocal(to, timeZone);
  const lastDay: CivilDate = { year: last.year, month: last.month, day: last.day };
  for (let i = 0; compareCivil(day, lastDay) <= 0 && i < 400; i++, day = addDays(day, 1)) {
    if (!takesOn(m, day)) continue;
    for (const t of m.times) {
      const [h, min] = t.split(':').map(Number) as [number, number];
      const at = fromLocal({ ...day, hour: h, minute: min, second: 0 }, timeZone);
      if (at >= from && at <= to) out.push({ scheduledAt: at, localDate: civilToIso(day), time: t });
    }
  }
  return out.sort((a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime());
}

/** Consumo médio por dia (considera os dias da semana em que toma). */
export function unitsPerDay(m: Pick<MedicationSchedule, 'times' | 'weekdays'> & { units_per_dose: number }): number {
  const daysPerWeek = m.weekdays ? m.weekdays.length : 7;
  return (m.units_per_dose * m.times.length * daysPerWeek) / 7;
}

/** Dias de estoque restantes (arredondado para baixo), ou null se não controla estoque. */
export function stockDaysLeft(m: Pick<MedicationSchedule, 'times' | 'weekdays'> & { units_per_dose: number; stock_units: number | null }): number | null {
  if (m.stock_units === null) return null;
  const perDay = unitsPerDay(m);
  return perDay > 0 ? Math.floor(m.stock_units / perDay) : null;
}

/** Precisa repor: estoque dura até `refill_days` ou menos (e o tratamento não acaba antes disso). */
export function needsRefill(
  m: Pick<MedicationSchedule, 'times' | 'weekdays' | 'end_date'> & { units_per_dose: number; stock_units: number | null; refill_days: number },
  today: CivilDate,
): boolean {
  const left = stockDaysLeft(m);
  if (left === null || left > m.refill_days) return false;
  if (m.end_date && compareCivil(addDays(today, left), civilFromIso(m.end_date)) >= 0) return false;
  return true;
}

/** "1 comprimido" / "2,5 ml" — formata quantidades com vírgula, sem zeros à toa. */
export const formatUnits = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
