import { describe, expect, it } from 'vitest';

import { doseSlots, medicationInputSchema, needsRefill, stockDaysLeft } from './medications.ts';

const tz = 'America/Sao_Paulo';
const base = { times: ['08:00', '20:00'], weekdays: null, start_date: '2026-12-01', end_date: null };

describe('remédios', () => {
  it('normaliza horários e dias (7 dias = todo dia)', () => {
    const r = medicationInputSchema.parse({ ...base, name: 'Vit D', dose: '1 cápsula', units_per_dose: 1, times: ['20:00', '08:00', '08:00'], weekdays: [0, 1, 2, 3, 4, 5, 6], stock_units: null, refill_days: 5 });
    expect(r.times).toEqual(['08:00', '20:00']);
    expect(r.weekdays).toBeNull();
  });

  it('doses no intervalo, no fuso local', () => {
    const s = doseSlots(base, new Date('2026-12-02T10:00:00Z'), new Date('2026-12-03T12:00:00Z'), tz);
    // 08:00 BRT = 11:00Z; 20:00 BRT = 23:00Z
    expect(s.map((x) => x.scheduledAt.toISOString())).toEqual(['2026-12-02T11:00:00.000Z', '2026-12-02T23:00:00.000Z', '2026-12-03T11:00:00.000Z']);
    expect(s[1]).toMatchObject({ localDate: '2026-12-02', time: '20:00' });
  });

  it('respeita início, fim e dias da semana', () => {
    const m = { times: ['09:00'], weekdays: [1, 3], start_date: '2026-12-02', end_date: '2026-12-09' }; // seg e qua
    const s = doseSlots(m, new Date('2026-11-29T00:00:00Z'), new Date('2026-12-20T00:00:00Z'), tz);
    expect(s.map((x) => x.localDate)).toEqual(['2026-12-02', '2026-12-07', '2026-12-09']);
  });

  it('estoque: dias restantes e aviso de recompra', () => {
    const m = { ...base, units_per_dose: 1, stock_units: 9, refill_days: 5 };
    expect(stockDaysLeft(m)).toBe(4);
    expect(needsRefill(m, { year: 2026, month: 12, day: 2 })).toBe(true);
    expect(needsRefill({ ...m, stock_units: 20 }, { year: 2026, month: 12, day: 2 })).toBe(false);
    // tratamento acaba antes do estoque: não precisa repor
    expect(needsRefill({ ...m, end_date: '2026-12-05' }, { year: 2026, month: 12, day: 2 })).toBe(false);
    expect(stockDaysLeft({ ...m, stock_units: null })).toBeNull();
  });
});
