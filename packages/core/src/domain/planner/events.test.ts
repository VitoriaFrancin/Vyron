import { describe, expect, it } from 'vitest';

import { buildRRule, eventInputSchema, presetFromRRule } from './events.ts';

const base = {
  title: 'Academia',
  starts_at: '2026-12-01T10:00:00.000Z',
  ends_at: '2026-12-01T11:00:00.000Z',
  timezone: 'America/Sao_Paulo',
};

describe('repetição pela interface', () => {
  it('monta e reconhece RRULE das opções', () => {
    expect(buildRRule('none')).toBeNull();
    expect(buildRRule('weekdays', '2027-03-31')).toBe('FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;UNTIL=20270331');
    expect(presetFromRRule('FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;UNTIL=20270331')).toEqual({ preset: 'weekdays', until: '2027-03-31' });
    expect(presetFromRRule('FREQ=MONTHLY')).toEqual({ preset: 'monthly', until: null });
    expect(presetFromRRule(null)).toEqual({ preset: 'none', until: null });
  });
  it('regra personalizada (ex. importada) não vira opção', () => {
    expect(presetFromRRule('FREQ=WEEKLY;INTERVAL=2;BYDAY=TU')).toBeNull();
  });
});

describe('eventInputSchema', () => {
  it('aceita evento válido com repetição', () => {
    expect(eventInputSchema.parse({ ...base, rrule: 'FREQ=WEEKLY;BYDAY=MO,WE,FR' }).all_day).toBe(false);
  });
  it('recusa fim antes do início', () => {
    expect(eventInputSchema.safeParse({ ...base, ends_at: '2026-12-01T09:00:00.000Z' }).success).toBe(false);
  });
  it('recusa repetição não suportada', () => {
    expect(eventInputSchema.safeParse({ ...base, rrule: 'FREQ=HOURLY' }).success).toBe(false);
    expect(eventInputSchema.safeParse({ ...base, rrule: 'FREQ=MONTHLY;BYDAY=1MO' }).success).toBe(false);
  });
});
