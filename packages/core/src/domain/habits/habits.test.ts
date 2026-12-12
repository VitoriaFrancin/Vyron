import { describe, expect, it } from 'vitest';

import { addDays, civilToIso } from '../planner/time.ts';

import {
  bestStreak,
  consistency,
  currentStreak,
  dayStatus,
  habitScore,
  monthCalendar,
  recentDays,
  dayProgress,
  describeWeekdays,
  habitInputSchema,
  heatmap,
  weekdaysToRRule,
} from './habits.ts';

const d = (iso: string) => {
  const [y, m, dd] = iso.split('-').map(Number);
  return { year: y!, month: m!, day: dd! };
};
const daily = { kind: 'boolean' as const, target: 1, weekdays: null, created_at: '2026-11-01T12:00:00Z' };
const mwf = { ...daily, weekdays: [1, 3, 5] }; // seg/qua/sex
const logs = (...dates: string[]) => dates.map((local_date) => ({ local_date, value: 1 }));

describe('sequência', () => {
  it('conta dias seguidos e não quebra se hoje ainda não foi feito', () => {
    // hoje = qui 03/12
    expect(currentStreak(daily, logs('2026-11-30', '2026-12-01', '2026-12-02'), d('2026-12-03'))).toBe(3);
    expect(currentStreak(daily, logs('2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03'), d('2026-12-03'))).toBe(4);
  });
  it('quebra num dia programado não cumprido', () => {
    expect(currentStreak(daily, logs('2026-11-29', '2026-12-01', '2026-12-02'), d('2026-12-03'))).toBe(2);
  });
  it('dias não programados não quebram a sequência', () => {
    // seg 30/11, qua 02/12, sex 04/12 feitos; hoje = dom 06/12
    expect(currentStreak(mwf, logs('2026-11-30', '2026-12-02', '2026-12-04'), d('2026-12-06'))).toBe(3);
  });
  it('melhor sequência', () => {
    expect(bestStreak(daily, logs('2026-11-01', '2026-11-02', '2026-11-03', '2026-11-05', '2026-11-06'), d('2026-11-10'))).toBe(3);
  });
  it('quantidade só conta quando atinge a meta', () => {
    const water = { ...daily, kind: 'quantity' as const, target: 8 };
    expect(currentStreak(water, [{ local_date: '2026-12-02', value: 8 }, { local_date: '2026-12-01', value: 5 }], d('2026-12-03'))).toBe(1);
  });
});

describe('consistência', () => {
  it('desconta hoje em aberto e dias anteriores à criação', () => {
    const h = { ...daily, created_at: '2026-12-01T12:00:00Z' };
    // 01 e 02 programados, 02 feito; hoje 03 em aberto não conta
    expect(consistency(h, logs('2026-12-02'), d('2026-11-01'), d('2026-12-31'), d('2026-12-03'))).toEqual({ done: 1, scheduled: 2, rate: 0.5 });
  });
  it('só dias programados', () => {
    // semana 30/11–06/12, hoje dom 06: seg, qua, sex programados; 2 feitos
    expect(consistency(mwf, logs('2026-11-30', '2026-12-04'), d('2026-11-30'), d('2026-12-06'), d('2026-12-06')).scheduled).toBe(3);
  });
});

describe('mapa de calor e anel', () => {
  it('intensidade = fração dos hábitos programados cumpridos; sem hábito = null', () => {
    const hs = [{ ...daily, id: 'a' }, { ...mwf, id: 'b' }];
    const m = heatmap(hs, [{ habit_id: 'a', local_date: '2026-11-30', value: 1 }], d('2026-11-30'), d('2026-12-01'));
    expect(m.get('2026-11-30')).toBe(0.5); // seg: a e b programados, a feito
    expect(m.get('2026-12-01')).toBe(0); // ter: só a, não feito
    expect(heatmap(hs, [], d('2026-10-01'), d('2026-10-01')).get('2026-10-01')).toBeNull(); // antes da criação
  });
  it('anel do dia', () => {
    expect(dayProgress({ habitsDue: 3, habitsDone: 2, tasksDue: 2, tasksDone: 1 })).toEqual({ done: 3, total: 5, ratio: 0.6 });
    expect(dayProgress({ habitsDue: 0, habitsDone: 0, tasksDue: 0, tasksDone: 0 }).ratio).toBe(0);
  });
});

describe('dias da semana', () => {
  it('gera RRULE e descrição', () => {
    expect(weekdaysToRRule(null)).toBe('FREQ=DAILY');
    expect(weekdaysToRRule([5, 1, 3])).toBe('FREQ=WEEKLY;BYDAY=MO,WE,FR');
    expect(describeWeekdays([1, 2, 3, 4, 5])).toBe('Dias úteis');
    expect(describeWeekdays([0, 6])).toBe('Fins de semana');
    expect(describeWeekdays([0, 3])).toBe('qua, dom');
  });
});

describe('habitInputSchema', () => {
  it('valida sim/não e quantidade', () => {
    expect(habitInputSchema.safeParse({ name: 'Ler', kind: 'boolean', target: 1, weekdays: null }).success).toBe(true);
    expect(habitInputSchema.safeParse({ name: 'Água', kind: 'quantity', target: 8, unit: 'copos', weekdays: null }).success).toBe(true);
    expect(habitInputSchema.safeParse({ name: 'Água', kind: 'quantity', target: 8, weekdays: null }).success).toBe(false);
    expect(habitInputSchema.safeParse({ name: 'x', kind: 'boolean', target: 3, weekdays: null }).success).toBe(false);
    expect(habitInputSchema.safeParse({ name: 'x', kind: 'boolean', target: 1, weekdays: [] }).success).toBe(false);
  });
});

describe('visão por hábito', () => {
  const h = { kind: 'quantity' as const, target: 8, weekdays: [1, 3, 5], created_at: '2026-11-30T12:00:00Z' }; // seg, qua, sex
  const today = { year: 2026, month: 12, day: 11 }; // sexta
  const logs = [
    { local_date: '2026-11-30', value: 8 }, // seg: feito
    { local_date: '2026-12-02', value: 3 }, // qua: parcial
    { local_date: '2026-12-06', value: 8 }, // dom: não programado, mas feito
  ];
  it('situação de cada dia', () => {
    expect(recentDays(h, logs, today, 7).map((d) => `${d.day}:${d.status}`)).toEqual([
      '5:off',
      '6:done',
      '7:missed',
      '8:off',
      '9:missed',
      '10:off',
      '11:pending',
    ]);
    expect(dayStatus(h, 3, { year: 2026, month: 12, day: 2 }, today)).toBe('partial');
    expect(dayStatus(h, 0, { year: 2026, month: 11, day: 27 }, today)).toBe('before');
    expect(dayStatus(h, 0, { year: 2026, month: 12, day: 14 }, today)).toBe('future');
  });
  it('calendário do mês começa no domingo', () => {
    const cal = monthCalendar(h, logs, 2026, 12, today);
    expect(cal[0]!.slice(0, 3)).toEqual([null, null, expect.objectContaining({ day: 1, status: 'off' })]); // 1/12/2026 é terça
    expect(cal.flat().filter(Boolean)).toHaveLength(31);
  });
  it('pontuação sobe com constância e não zera com uma falha', () => {
    const daily = { kind: 'boolean' as const, target: 1, weekdays: null, created_at: '2026-11-01T12:00:00Z' };
    const all = Array.from({ length: 40 }, (_, i) => ({ local_date: civilToIso(addDays({ year: 2026, month: 11, day: 1 }, i)), value: 1 }));
    const s1 = habitScore(daily, all, today);
    const s2 = habitScore(daily, all.filter((l) => l.local_date !== '2026-12-10'), today);
    expect(s1).toBeGreaterThan(80);
    expect(s2).toBeLessThan(s1);
    expect(s2).toBeGreaterThan(70);
    expect(habitScore(daily, [], today)).toBe(0);
  });
});
