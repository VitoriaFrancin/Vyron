import { describe, expect, it } from 'vitest';

import { addDays, civilFromIso, civilToIso, dayRange, fromLocal, monthRange, today, toLocal, weekRange, weekday } from './time.ts';

const SP = 'America/Sao_Paulo';

describe('fuso horário', () => {
  it('converte local ↔ UTC em São Paulo (UTC-3)', () => {
    const d = fromLocal({ year: 2026, month: 12, day: 1, hour: 7, minute: 30, second: 0 }, SP);
    expect(d.toISOString()).toBe('2026-12-01T10:30:00.000Z');
    expect(toLocal(d, SP)).toMatchObject({ day: 1, hour: 7, minute: 30 });
  });

  it('respeita horário de verão em Nova York', () => {
    expect(fromLocal({ year: 2026, month: 1, day: 15, hour: 9, minute: 0, second: 0 }, 'America/New_York').toISOString()).toBe(
      '2026-01-15T14:00:00.000Z',
    );
    expect(fromLocal({ year: 2026, month: 7, day: 15, hour: 9, minute: 0, second: 0 }, 'America/New_York').toISOString()).toBe(
      '2026-07-15T13:00:00.000Z',
    );
  });

  it('dia local de São Paulo começa às 03:00 UTC', () => {
    const r = dayRange({ year: 2026, month: 12, day: 1 }, SP);
    expect(r.from.toISOString()).toBe('2026-12-01T03:00:00.000Z');
    expect(r.to.toISOString()).toBe('2026-12-02T03:00:00.000Z');
  });

  it('hoje depende do fuso', () => {
    const now = new Date('2026-12-02T02:00:00Z'); // 23h do dia 1 em SP
    expect(civilToIso(today(SP, now))).toBe('2026-12-01');
    expect(civilToIso(today('UTC', now))).toBe('2026-12-02');
  });
});

describe('calendário', () => {
  it('semana começa na segunda', () => {
    const r = weekRange({ year: 2026, month: 12, day: 3 }, SP); // quinta
    expect(civilToIso(r.start)).toBe('2026-11-30');
  });
  it('mês inteiro', () => {
    const r = monthRange({ year: 2026, month: 2, day: 10 }, SP);
    expect(r.from.toISOString()).toBe('2026-02-01T03:00:00.000Z');
    expect(r.to.toISOString()).toBe('2026-03-01T03:00:00.000Z');
  });
  it('soma dias atravessando o ano', () => {
    expect(civilToIso(addDays({ year: 2026, month: 12, day: 30 }, 3))).toBe('2027-01-02');
    expect(weekday({ year: 2026, month: 12, day: 1 })).toBe(2); // terça
  });
  it('valida datas ISO', () => {
    expect(civilFromIso('2028-02-29')).toEqual({ year: 2028, month: 2, day: 29 });
    expect(() => civilFromIso('2026-02-29')).toThrow(RangeError);
    expect(() => civilFromIso('01/12/2026')).toThrow(RangeError);
  });
});
