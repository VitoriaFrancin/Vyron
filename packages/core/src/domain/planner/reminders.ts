import { expandOccurrences, type EventLike } from './recurrence.ts';
import { civilFromIso, fromLocal } from './time.ts';

/** Opções de lembrete oferecidas na interface (minutos antes). */
export const REMINDER_OPTIONS = [
  { minutes: 0, label: 'Na hora' },
  { minutes: 10, label: '10 min antes' },
  { minutes: 30, label: '30 min antes' },
  { minutes: 60, label: '1 h antes' },
  { minutes: 1440, label: '1 dia antes' },
] as const;

/** Hora usada para tarefas com data e sem horário. */
export const DEFAULT_TASK_TIME = '09:00';

/** Início de uma tarefa para fins de lembrete (data + hora, ou 09:00 local). */
export function taskStart(dueDate: string, dueTime: string | null, timeZone: string): Date {
  const [h, m] = (dueTime ?? DEFAULT_TASK_TIME).split(':').map(Number);
  return fromLocal({ ...civilFromIso(dueDate), hour: h ?? 9, minute: m ?? 0, second: 0 }, timeZone);
}

export function reminderAt(start: Date, offsetMinutes: number): Date {
  return new Date(start.getTime() - offsetMinutes * 60_000);
}

/**
 * Próxima ocorrência do evento cujo lembrete ainda não passou (lembrete > after).
 * Usado para agendar o primeiro lembrete e, após o envio, o seguinte (eventos recorrentes).
 */
export function nextOccurrenceStart(event: EventLike, offsetMinutes: number, after: Date, horizonDays = 400): Date | null {
  const from = new Date(after.getTime() + offsetMinutes * 60_000);
  const to = new Date(from.getTime() + horizonDays * 86_400_000);
  for (const o of expandOccurrences(event, { from, to })) {
    if (reminderAt(o.start, offsetMinutes) > after) return o.start;
  }
  return null;
}
