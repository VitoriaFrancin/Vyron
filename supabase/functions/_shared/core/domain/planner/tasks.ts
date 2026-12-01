import { z } from 'zod';

import { type CivilDate, civilFromIso, civilToIso, compareCivil } from './time.ts';

export const TASK_STATUSES = ['todo', 'doing', 'done', 'canceled'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const PRIORITY_LABELS = ['Sem prioridade', 'Baixa', 'Média', 'Alta'] as const;

const isoDate = z.string().refine((v) => {
  try {
    civilFromIso(v);
    return true;
  } catch {
    return false;
  }
}, 'Data inválida (use AAAA-MM-DD)');
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora inválida (use HH:MM)');

/** Mesmas regras do banco (tabela public.tasks). Usado no app e nas ferramentas da IA. */
export const taskInputSchema = z
  .object({
    title: z.string().trim().min(1, 'Informe um título').max(200, 'Título muito longo'),
    notes: z.string().max(5000).nullish(),
    priority: z.number().int().min(0).max(3).default(0),
    due_date: isoDate.nullish(),
    due_time: time.nullish(),
    project_id: z.uuid().nullish(),
    parent_task_id: z.uuid().nullish(),
  })
  .refine((t) => !t.due_time || t.due_date, { message: 'Hora exige data', path: ['due_time'] });
export type TaskInput = z.infer<typeof taskInputSchema>;

export type TaskLike = {
  id: string;
  status: TaskStatus;
  priority: number;
  due_date: string | null;
  due_time: string | null;
  sort_order: number;
  created_at: string;
};

export type TaskGroups<T> = { overdue: T[]; today: T[]; upcoming: T[]; someday: T[] };

/** Ordem: prioridade (alta primeiro), data, hora, ordem manual, criação. */
export function compareTasks(a: TaskLike, b: TaskLike): number {
  return (
    b.priority - a.priority ||
    (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999') ||
    (a.due_time ?? '99').localeCompare(b.due_time ?? '99') ||
    a.sort_order - b.sort_order ||
    a.created_at.localeCompare(b.created_at)
  );
}

/** Agrupa tarefas abertas (todo/doing) relativas a "hoje" (data civil no fuso da usuária). */
export function groupOpenTasks<T extends TaskLike>(tasks: T[], todayDate: CivilDate): TaskGroups<T> {
  const groups: TaskGroups<T> = { overdue: [], today: [], upcoming: [], someday: [] };
  const todayIso = civilToIso(todayDate);
  for (const t of tasks) {
    if (t.status !== 'todo' && t.status !== 'doing') continue;
    if (!t.due_date) groups.someday.push(t);
    else if (t.due_date < todayIso) groups.overdue.push(t);
    else if (t.due_date === todayIso) groups.today.push(t);
    else groups.upcoming.push(t);
  }
  for (const k of Object.keys(groups) as (keyof TaskGroups<T>)[]) groups[k].sort(compareTasks);
  return groups;
}

/** Rótulo curto do prazo, ex.: "Hoje 14:00", "Amanhã", "Atrasada há 3 dias", "12/12". */
export function dueLabel(due_date: string | null, due_time: string | null, todayDate: CivilDate): string | null {
  if (!due_date) return null;
  const d = civilFromIso(due_date);
  const diff = Math.round((Date.UTC(d.year, d.month - 1, d.day) - Date.UTC(todayDate.year, todayDate.month - 1, todayDate.day)) / 86_400_000);
  const hour = due_time ? ` ${due_time.slice(0, 5)}` : '';
  if (diff === 0) return `Hoje${hour}`;
  if (diff === 1) return `Amanhã${hour}`;
  if (diff === -1) return 'Atrasada desde ontem';
  if (diff < -1) return `Atrasada há ${-diff} dias`;
  const sameYear = compareCivil({ ...d, month: 1, day: 1 }, { ...todayDate, month: 1, day: 1 }) === 0;
  return `${String(d.day).padStart(2, '0')}/${String(d.month).padStart(2, '0')}${sameYear ? '' : `/${d.year}`}${hour}`;
}
