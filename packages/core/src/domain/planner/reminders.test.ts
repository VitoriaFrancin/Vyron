import { describe, expect, it } from 'vitest';

import { nextOccurrenceStart, reminderAt, taskStart } from './reminders.ts';

const SP = 'America/Sao_Paulo';

describe('lembretes', () => {
  it('tarefa sem hora usa 09:00 local', () => {
    expect(taskStart('2026-12-03', null, SP).toISOString()).toBe('2026-12-03T12:00:00.000Z');
    expect(taskStart('2026-12-03', '14:30', SP).toISOString()).toBe('2026-12-03T17:30:00.000Z');
  });
  it('calcula o horário do lembrete', () => {
    expect(reminderAt(new Date('2026-12-03T17:30:00Z'), 60).toISOString()).toBe('2026-12-03T16:30:00.000Z');
  });
  it('próxima ocorrência de evento recorrente cujo lembrete ainda não passou', () => {
    const ev = { startsAt: new Date('2026-11-30T10:00:00Z'), endsAt: new Date('2026-11-30T11:00:00Z'), timezone: SP, rrule: 'FREQ=WEEKLY;BYDAY=MO,WE,FR' };
    // Quarta 02/12 06:55 SP (09:55Z): lembrete de 10 min das 07:00 já passou (06:50) → próxima é sexta
    expect(nextOccurrenceStart(ev, 10, new Date('2026-12-02T09:55:00Z'))?.toISOString()).toBe('2026-12-04T10:00:00.000Z');
    // Quarta 06:45 SP: lembrete das 06:50 ainda vai acontecer → quarta
    expect(nextOccurrenceStart(ev, 10, new Date('2026-12-02T09:45:00Z'))?.toISOString()).toBe('2026-12-02T10:00:00.000Z');
  });
  it('evento único já passado não tem próxima ocorrência', () => {
    const ev = { startsAt: new Date('2026-12-01T10:00:00Z'), endsAt: new Date('2026-12-01T11:00:00Z'), timezone: SP, rrule: null };
    expect(nextOccurrenceStart(ev, 0, new Date('2026-12-02T00:00:00Z'))).toBeNull();
  });
});
