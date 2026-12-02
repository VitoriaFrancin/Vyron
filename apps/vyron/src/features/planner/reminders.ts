import { fromLocal, nextOccurrenceStart, reminderAt, taskStart, today, weekdaysToRRule } from '@vyron/core';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

export type ReminderTarget = { kind: 'task' | 'event' | 'habit' | 'routine' | 'workout'; id: string };

const column = (t: ReminderTarget) => `${t.kind}_id` as const;

/** Antecedência (minutos) do lembrete pendente, ou null se não houver. */
export function useReminderOffset(target: ReminderTarget | null) {
  return useQuery({
    enabled: target !== null,
    queryKey: ['reminder', target?.kind, target?.id],
    queryFn: async (): Promise<number | null> => {
      const { data, error } = await supabase
        .from('reminders')
        .select('offset_minutes')
        .eq(column(target!), target!.id)
        .is('sent_at', null)
        .maybeSingle();
      if (error) throw error;
      return data?.offset_minutes ?? null;
    },
  });
}

type TaskTiming = { due_date: string | null; due_time: string | null; timezone: string };
type EventTiming = { starts_at: string; ends_at: string; timezone: string; rrule: string | null };
type WeeklyTiming = { time: string; weekdays: number[] | null; timezone: string };

/** Hábito/rotina: lembrete no horário dos dias programados, a partir de hoje. */
export function weeklyAsEvent(t: WeeklyTiming): EventTiming {
  const [h, m] = t.time.split(':').map(Number);
  const start = fromLocal({ ...today(t.timezone), hour: h ?? 0, minute: m ?? 0, second: 0 }, t.timezone).toISOString();
  return { starts_at: start, ends_at: start, timezone: t.timezone, rrule: weekdaysToRRule(t.weekdays) };
}

/**
 * Substitui o lembrete pendente do alvo. Retorna false quando não há horário futuro para lembrar
 * (tarefa sem data, ou horário já passado).
 */
export async function syncReminder(target: ReminderTarget, offset: number | null, timing: TaskTiming | EventTiming | WeeklyTiming): Promise<boolean> {
  const del = await supabase.from('reminders').delete().eq(column(target), target.id).is('sent_at', null);
  if (del.error) throw del.error;
  if (offset === null) return true;

  const now = new Date();
  let at: Date | null = null;
  if ('due_date' in timing) {
    if (timing.due_date) at = reminderAt(taskStart(timing.due_date, timing.due_time, timing.timezone), offset);
  } else {
    if ('weekdays' in timing) timing = weeklyAsEvent(timing);
    const next = nextOccurrenceStart(
      { startsAt: new Date(timing.starts_at), endsAt: new Date(timing.ends_at), timezone: timing.timezone, rrule: timing.rrule },
      offset,
      now,
    );
    if (next) at = reminderAt(next, offset);
  }
  if (!at || at <= now) return false;
  const ins = await supabase.from('reminders').insert({ [column(target)]: target.id, offset_minutes: offset, remind_at: at.toISOString() });
  if (ins.error) throw ins.error;
  return true;
}

export function useInvalidateReminder() {
  const qc = useQueryClient();
  return (t: ReminderTarget) => qc.invalidateQueries({ queryKey: ['reminder', t.kind, t.id] });
}
