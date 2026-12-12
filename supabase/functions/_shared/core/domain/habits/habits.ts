import { z } from 'zod';

import { addDays, type CivilDate, civilFromIso, civilToIso, compareCivil, weekday } from '../planner/time.ts';

/** Hábito: sim/não ou quantidade com meta; todos os dias ou dias fixos da semana (0 = domingo). */
export type HabitLike = {
  kind: 'boolean' | 'quantity';
  target: number; // boolean: 1
  weekdays: number[] | null; // null = todos os dias
  created_at: string; // ISO; dias antes da criação não contam
};
export type HabitLog = { local_date: string; value: number };

const WEEK_CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
export const WEEKDAY_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

export const habitInputSchema = z
  .object({
    name: z.string().trim().min(1, 'Informe um nome').max(80, 'Nome muito longo'),
    kind: z.enum(['boolean', 'quantity']),
    target: z.number().positive('A meta deve ser maior que zero').max(100000),
    unit: z.string().trim().max(20).nullish(),
    weekdays: z.array(z.number().int().min(0).max(6)).min(1, 'Escolha ao menos um dia').max(7).nullable(),
    reminder_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora inválida').nullish(),
    icon: z.string().regex(/^[a-z][a-z0-9-]{0,29}$/).nullish(),
    color: z.string().regex(/^[a-z]{1,16}$/).nullish(),
  })
  .refine((h) => h.kind === 'quantity' || h.target === 1, { message: 'Hábito sim/não tem meta 1', path: ['target'] })
  .refine((h) => h.kind === 'boolean' || (h.unit ?? '').length > 0, { message: 'Informe a unidade (ex.: copos, páginas)', path: ['unit'] });
export type HabitInput = z.infer<typeof habitInputSchema>;

export const isScheduled = (h: Pick<HabitLike, 'weekdays'>, d: CivilDate) => !h.weekdays || h.weekdays.includes(weekday(d));
export const isDone = (h: Pick<HabitLike, 'target'>, value: number | undefined) => (value ?? 0) >= h.target;

/** RRULE semanal a partir dos dias (para lembretes). null/7 dias = todo dia. */
export function weekdaysToRRule(days: number[] | null): string {
  if (!days || days.length === 7) return 'FREQ=DAILY';
  const sorted = [...new Set(days)].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  return `FREQ=WEEKLY;BYDAY=${sorted.map((d) => WEEK_CODES[d]).join(',')}`;
}

export function describeWeekdays(days: number[] | null): string {
  if (!days || days.length === 7) return 'Todos os dias';
  const set = new Set(days);
  if (set.size === 5 && [1, 2, 3, 4, 5].every((d) => set.has(d))) return 'Dias úteis';
  if (set.size === 2 && set.has(0) && set.has(6)) return 'Fins de semana';
  return [...set].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => WEEKDAY_SHORT[d]).join(', ');
}

/** Data de criação (prefixo do ISO em UTC: no máximo 1 dia de diferença, irrelevante para as contagens). */
function startDate(h: HabitLike): CivilDate {
  return civilFromIso(h.created_at.slice(0, 10));
}

/**
 * Sequência atual: dias programados seguidos cumpridos, contando de hoje para trás.
 * Se hoje é dia programado e ainda não foi cumprido, a sequência não quebra (o dia não acabou).
 */
export function currentStreak(h: HabitLike, logs: HabitLog[], today: CivilDate): number {
  const byDate = new Map(logs.map((l) => [l.local_date, l.value]));
  const start = startDate(h);
  let d = today;
  let streak = 0;
  if (isScheduled(h, d) && !isDone(h, byDate.get(civilToIso(d)))) d = addDays(d, -1);
  for (let i = 0; i < 3660 && compareCivil(d, start) >= 0; i++, d = addDays(d, -1)) {
    if (!isScheduled(h, d)) continue;
    if (!isDone(h, byDate.get(civilToIso(d)))) break;
    streak++;
  }
  return streak;
}

/** Melhor sequência histórica (dias programados seguidos cumpridos). */
export function bestStreak(h: HabitLike, logs: HabitLog[], today: CivilDate): number {
  const byDate = new Map(logs.map((l) => [l.local_date, l.value]));
  let best = 0;
  let run = 0;
  for (let d = startDate(h), i = 0; compareCivil(d, today) <= 0 && i < 3660; d = addDays(d, 1), i++) {
    if (!isScheduled(h, d)) continue;
    if (isDone(h, byDate.get(civilToIso(d)))) best = Math.max(best, ++run);
    else if (compareCivil(d, today) < 0) run = 0; // hoje ainda em aberto não zera
  }
  return best;
}

/** Consistência: dias programados cumpridos ÷ dias programados no intervalo (até hoje, desde a criação). */
export function consistency(h: HabitLike, logs: HabitLog[], from: CivilDate, to: CivilDate, today: CivilDate): { done: number; scheduled: number; rate: number } {
  const byDate = new Map(logs.map((l) => [l.local_date, l.value]));
  const start = startDate(h);
  let done = 0;
  let scheduled = 0;
  for (let d = compareCivil(from, start) < 0 ? start : from; compareCivil(d, to) <= 0 && compareCivil(d, today) <= 0; d = addDays(d, 1)) {
    if (!isScheduled(h, d)) continue;
    const ok = isDone(h, byDate.get(civilToIso(d)));
    // hoje só conta se já cumprido
    if (compareCivil(d, today) === 0 && !ok) continue;
    scheduled++;
    if (ok) done++;
  }
  return { done, scheduled, rate: scheduled ? done / scheduled : 0 };
}

/** Intensidade por dia (0 a 1) para o mapa de calor: fração dos hábitos programados cumpridos. */
export function heatmap(habits: (HabitLike & { id: string })[], logs: (HabitLog & { habit_id: string })[], from: CivilDate, to: CivilDate): Map<string, number | null> {
  const done = new Map<string, number>();
  for (const l of logs) done.set(`${l.habit_id}|${l.local_date}`, l.value);
  const out = new Map<string, number | null>();
  for (let d = from; compareCivil(d, to) <= 0; d = addDays(d, 1)) {
    const iso = civilToIso(d);
    const due = habits.filter((h) => isScheduled(h, d) && compareCivil(d, startDate(h)) >= 0);
    out.set(iso, due.length ? due.filter((h) => isDone(h, done.get(`${h.id}|${iso}`))).length / due.length : null);
  }
  return out;
}

/** Progresso do dia para o anel: hábitos programados cumpridos + tarefas do dia concluídas. */
export function dayProgress(input: { habitsDue: number; habitsDone: number; tasksDue: number; tasksDone: number }): { done: number; total: number; ratio: number } {
  const total = input.habitsDue + input.tasksDue;
  const done = input.habitsDone + input.tasksDone;
  return { done, total, ratio: total ? done / total : 0 };
}

// --- Visão por hábito (calendário, semana, pontuação) --------------------------------------------

export type DayStatus = 'done' | 'partial' | 'missed' | 'pending' | 'off' | 'future' | 'before';

/**
 * Situação de um dia para o hábito:
 * done (cumpriu), partial (quantidade abaixo da meta), missed (dia programado que passou sem cumprir),
 * pending (hoje, ainda dá tempo), off (não programado), future, before (antes de o hábito existir).
 */
export function dayStatus(h: HabitLike, value: number | undefined, d: CivilDate, today: CivilDate): DayStatus {
  if (compareCivil(d, startDate(h)) < 0) return 'before';
  if (compareCivil(d, today) > 0) return 'future';
  if (!isScheduled(h, d)) return (value ?? 0) > 0 && isDone(h, value) ? 'done' : 'off';
  if (isDone(h, value)) return 'done';
  if ((value ?? 0) > 0) return 'partial';
  return compareCivil(d, today) === 0 ? 'pending' : 'missed';
}

/** Os `n` dias até hoje (do mais antigo ao mais recente), com a situação de cada um. */
export function recentDays(h: HabitLike, logs: HabitLog[], today: CivilDate, n = 7) {
  const byDate = new Map(logs.map((l) => [l.local_date, l.value]));
  return Array.from({ length: n }, (_, i) => {
    const d = addDays(today, i - (n - 1));
    const iso = civilToIso(d);
    return { date: iso, day: d.day, weekday: weekday(d), value: byDate.get(iso) ?? 0, status: dayStatus(h, byDate.get(iso), d, today) };
  });
}

/** Calendário do mês: semanas (domingo a sábado) com a situação de cada dia; null = fora do mês. */
export function monthCalendar(h: HabitLike, logs: HabitLog[], year: number, month: number, today: CivilDate) {
  const byDate = new Map(logs.map((l) => [l.local_date, l.value]));
  const first: CivilDate = { year, month, day: 1 };
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells: ({ date: string; day: number; value: number; status: DayStatus } | null)[] = Array.from({ length: weekday(first) }, () => null);
  for (let day = 1; day <= days; day++) {
    const d = { year, month, day };
    const iso = civilToIso(d);
    cells.push({ date: iso, day, value: byDate.get(iso) ?? 0, status: dayStatus(h, byDate.get(iso), d, today) });
  }
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

/**
 * Pontuação do hábito (0–100): média móvel exponencial dos dias programados, como no Loop Habit Tracker.
 * Cada dia cumprido puxa para cima e cada falha puxa para baixo aos poucos; uma falha não zera o progresso.
 * Quantidade conta proporcional à meta. Hoje só entra se já foi cumprido.
 */
export function habitScore(h: HabitLike, logs: HabitLog[], today: CivilDate): number {
  const byDate = new Map(logs.map((l) => [l.local_date, l.value]));
  const m = Math.pow(0.5, 1 / 13); // meia-vida de ~13 dias programados
  let score = 0;
  for (let d = startDate(h); compareCivil(d, today) <= 0; d = addDays(d, 1)) {
    if (!isScheduled(h, d)) continue;
    const v = byDate.get(civilToIso(d)) ?? 0;
    if (compareCivil(d, today) === 0 && !isDone(h, v)) break;
    const check = Math.min(1, v / h.target);
    score = score * m + (1 - m) * check;
  }
  return Math.round(score * 100);
}
