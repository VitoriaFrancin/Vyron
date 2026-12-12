import { z } from 'zod';

import { addDays, type CivilDate, civilFromIso, civilToIso, weekday } from '../planner/time.ts';

export type ExerciseKind = 'strength' | 'cardio';

export const MUSCLE_GROUPS = ['Peito', 'Costas', 'Ombros', 'Bíceps', 'Tríceps', 'Pernas', 'Posterior', 'Glúteos', 'Panturrilha', 'Abdômen', 'Cardio', 'Outros'] as const;

export const exerciseInputSchema = z.object({
  name: z.string().trim().min(1, 'Informe o nome').max(60),
  muscle_group: z.enum(MUSCLE_GROUPS),
  kind: z.enum(['strength', 'cardio']),
});

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const templateInputSchema = z.object({
  name: z.string().trim().min(1, 'Informe o nome').max(40),
  weekdays: z.array(z.number().int().min(0).max(6)).max(7).nullable(), // null = sem dia fixo
  reminder_time: time.nullable(),
});

/** Série registrada. Musculação: reps/peso. Cardio: duração (s) e distância (m). */
export type SetLog = {
  exercise_id: string;
  session_id: string;
  date: string; // AAAA-MM-DD do treino
  reps: number | null;
  weight_kg: number | null;
  duration_s: number | null;
  distance_m: number | null;
  done: boolean;
};

/** 1RM estimado (Epley). Com 1 repetição, é o próprio peso. Acima de 12 reps a estimativa piora; limitamos a 12. */
export function e1rm(weightKg: number, reps: number): number {
  if (reps <= 0 || weightKg <= 0) return 0;
  if (reps === 1) return weightKg;
  return Math.round(weightKg * (1 + Math.min(reps, 12) / 30) * 10) / 10;
}

export type Best = { maxWeight: number; maxE1rm: number; maxDistanceM: number; bestPaceSPerKm: number | null };

/** Melhores marcas de um exercício a partir das séries concluídas. */
export function bestOf(sets: SetLog[]): Best {
  const b: Best = { maxWeight: 0, maxE1rm: 0, maxDistanceM: 0, bestPaceSPerKm: null };
  for (const s of sets) {
    if (!s.done) continue;
    if (s.weight_kg && s.reps) {
      b.maxWeight = Math.max(b.maxWeight, s.weight_kg);
      b.maxE1rm = Math.max(b.maxE1rm, e1rm(s.weight_kg, s.reps));
    }
    if (s.distance_m) b.maxDistanceM = Math.max(b.maxDistanceM, s.distance_m);
    const p = pace(s);
    if (p !== null && (b.bestPaceSPerKm === null || p < b.bestPaceSPerKm)) b.bestPaceSPerKm = p;
  }
  return b;
}

export type PR = 'weight' | 'e1rm' | 'distance' | 'pace';

/**
 * Recordes que uma série bate em relação ao histórico anterior. Sem histórico não há recorde
 * (a primeira vez não conta, senão todo exercício novo "bateria recorde").
 */
export function personalRecords(set: Omit<SetLog, 'done'>, previous: Best, hasHistory: boolean): PR[] {
  if (!hasHistory) return [];
  const out: PR[] = [];
  if (set.weight_kg && set.reps) {
    if (set.weight_kg > previous.maxWeight) out.push('weight');
    else if (e1rm(set.weight_kg, set.reps) > previous.maxE1rm) out.push('e1rm');
  }
  if (set.distance_m && set.distance_m > previous.maxDistanceM) out.push('distance');
  const p = pace(set);
  if (p !== null && previous.bestPaceSPerKm !== null && p < previous.bestPaceSPerKm && (set.distance_m ?? 0) >= 1000) out.push('pace');
  return out;
}

/** Ritmo em segundos por km (só com distância ≥ 100 m). */
export function pace(s: Pick<SetLog, 'duration_s' | 'distance_m'>): number | null {
  if (!s.duration_s || !s.distance_m || s.distance_m < 100) return null;
  return Math.round(s.duration_s / (s.distance_m / 1000));
}

export const formatPace = (sPerKm: number) => `${Math.floor(sPerKm / 60)}'${String(sPerKm % 60).padStart(2, '0')}"/km`;
export const formatKg = (kg: number) => `${kg.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} kg`;
export function formatDuration(s: number) {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h ? `${h}h${String(m).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
}

/** Séries da última sessão em que o exercício apareceu (para pré-preencher o treino). */
export function lastSessionSets(history: SetLog[], exerciseId: string): SetLog[] {
  const mine = history.filter((s) => s.exercise_id === exerciseId && s.done);
  if (!mine.length) return [];
  const lastDate = mine.reduce((d, s) => (s.date > d ? s.date : d), '');
  const lastSession = mine.filter((s) => s.date === lastDate).at(-1)!.session_id;
  return mine.filter((s) => s.session_id === lastSession);
}

/** Evolução por sessão: maior carga, melhor 1RM estimado, volume (kg × reps), distância e ritmo. */
export function progressByDay(history: SetLog[], exerciseId: string) {
  const byDay = new Map<string, SetLog[]>();
  for (const s of history) if (s.exercise_id === exerciseId && s.done) byDay.set(s.date, [...(byDay.get(s.date) ?? []), s]);
  return [...byDay]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, sets]) => {
      const b = bestOf(sets);
      return {
        date,
        maxWeight: b.maxWeight,
        e1rm: b.maxE1rm,
        volume: sets.reduce((v, s) => v + (s.weight_kg ?? 0) * (s.reps ?? 0), 0),
        distanceM: sets.reduce((v, s) => v + (s.distance_m ?? 0), 0),
        pace: b.bestPaceSPerKm,
      };
    });
}

/** Segunda-feira da semana da data (semanas de treino começam na segunda). */
export function weekStart(d: CivilDate): CivilDate {
  return addDays(d, -((weekday(d) + 6) % 7));
}

/**
 * Treinos por semana nas últimas `weeks` semanas (da mais antiga à atual) e sequência de semanas
 * seguidas batendo a meta. A semana atual só entra na sequência se já bateu a meta (ainda não acabou).
 */
export function weeklyFrequency(sessionDates: string[], today: CivilDate, weeks: number, goal: number) {
  const current = weekStart(today);
  const days = new Set(sessionDates);
  const counts: { week: string; count: number }[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const start = addDays(current, -7 * i);
    let n = 0;
    for (let k = 0; k < 7; k++) if (days.has(civilToIso(addDays(start, k)))) n++;
    counts.push({ week: civilToIso(start), count: n });
  }
  let streak = 0;
  for (let i = counts.length - 1; i >= 0; i--) {
    const isCurrent = i === counts.length - 1;
    if (counts[i]!.count >= goal) streak++;
    else if (!isCurrent) break;
  }
  return { counts, streak, thisWeek: counts.at(-1)!.count };
}

/** Fichas programadas para o dia. */
export function templatesFor<T extends { weekdays: number[] | null }>(templates: T[], date: string): T[] {
  const wd = weekday(civilFromIso(date));
  return templates.filter((t) => t.weekdays?.includes(wd));
}

// --- Fila de treinos (1 → 2 → 3) --------------------------------------------------------------------

export type RotationSession = { template_id: string | null; local_date: string; finished_at: string | null };
export type RotationTemplate = { id: string; weekdays: number[] | null };

/**
 * Plano do dia no modo fila: os treinos com dia marcado formam uma sequência (na ordem das fichas) e os dias
 * marcados viram "dias de treino" genéricos. Quem falta não perde o treino: ele passa para o próximo dia em que
 * você treinar. Fora dos dias de treino, o card só aparece se ficou treino para trás (remarcação).
 */
export function rotationPlan<T extends RotationTemplate>(templates: T[], sessions: RotationSession[], today: CivilDate) {
  const queue = templates.filter((t) => t.weekdays?.length);
  const todayIso = civilToIso(today);
  const days = new Set(queue.flatMap((t) => t.weekdays ?? []));
  const isTrainingDay = days.has(weekday(today));
  const ids = new Set(queue.map((t) => t.id));
  const finished = sessions
    .filter((s) => s.finished_at && s.template_id && ids.has(s.template_id))
    .sort((a, b) => (b.local_date + b.finished_at).localeCompare(a.local_date + a.finished_at));
  const last = finished[0];
  const doneToday = last?.local_date === todayIso ? queue.find((t) => t.id === last.template_id) ?? null : null;
  const lastIdx = last ? queue.findIndex((t) => t.id === last.template_id) : -1;
  const next = queue.length ? queue[(lastIdx + 1) % queue.length]! : null;

  // Ficou para trás se algum dia de treino passou (depois do último treino, antes de hoje) sem treino.
  let behind = false;
  if (next && !doneToday) {
    const from = last ? addDays(civilFromIso(last.local_date), 1) : addDays(today, -7);
    for (let d = from; civilToIso(d) < todayIso; d = addDays(d, 1)) {
      if (days.has(weekday(d))) {
        behind = true;
        break;
      }
    }
  }
  return { queue, next, doneToday, isTrainingDay, behind, suggest: !doneToday && next !== null && (isTrainingDay || behind) ? next : null };
}

/** Treino previsto numa data (hoje ou futura) no modo fila, para a agenda. */
export function rotationFor<T extends RotationTemplate>(templates: T[], sessions: RotationSession[], date: string, today: CivilDate): T | null {
  const plan = rotationPlan(templates, sessions, today);
  const todayIso = civilToIso(today);
  if (date < todayIso || !plan.next) return null;
  if (date === todayIso) return plan.doneToday ?? plan.suggest;
  const days = new Set(plan.queue.flatMap((t) => t.weekdays ?? []));
  const target = civilFromIso(date);
  if (!days.has(weekday(target))) return null;
  // Conta quantos treinos acontecem antes dessa data a partir do próximo da fila.
  let idx = plan.queue.indexOf(plan.next);
  if (plan.suggest) idx += 1; // hoje ainda vai treinar o próximo
  for (let d = addDays(today, 1); civilToIso(d) < date; d = addDays(d, 1)) if (days.has(weekday(d))) idx += 1;
  return plan.queue[idx % plan.queue.length]!;
}
