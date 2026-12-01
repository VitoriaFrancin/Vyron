import { nextOccurrenceStart, reminderAt, taskStart } from '@vyron/core';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

export type ReminderTarget = { kind: 'task'; id: string } | { kind: 'event'; id: string };

const column = (t: ReminderTarget) => (t.kind === 'task' ? 'task_id' : 'event_id');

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

/**
 * Substitui o lembrete pendente do alvo. Retorna false quando não há horário futuro para lembrar
 * (tarefa sem data, ou horário já passado).
 */
export async function syncReminder(target: ReminderTarget, offset: number | null, timing: TaskTiming | EventTiming): Promise<boolean> {
  const del = await supabase.from('reminders').delete().eq(column(target), target.id).is('sent_at', null);
  if (del.error) throw del.error;
  if (offset === null) return true;

  const now = new Date();
  let at: Date | null = null;
  if ('due_date' in timing) {
    if (timing.due_date) at = reminderAt(taskStart(timing.due_date, timing.due_time, timing.timezone), offset);
  } else {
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
