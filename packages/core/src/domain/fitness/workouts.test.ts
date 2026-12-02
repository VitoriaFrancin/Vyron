import { describe, expect, it } from 'vitest';

import { bestOf, e1rm, formatPace, lastSessionSets, pace, personalRecords, progressByDay, type SetLog, templatesFor, weeklyFrequency } from './workouts.ts';

const set = (p: Partial<SetLog>): SetLog => ({ exercise_id: 'supino', session_id: 's1', date: '2026-11-01', reps: null, weight_kg: null, duration_s: null, distance_m: null, done: true, ...p });

describe('treinos', () => {
  it('1RM estimado', () => {
    expect(e1rm(100, 1)).toBe(100);
    expect(e1rm(100, 10)).toBe(133.3);
    expect(e1rm(100, 20)).toBe(e1rm(100, 12));
  });

  it('recorde: carga, 1RM e nada na primeira vez', () => {
    const hist = [set({ reps: 10, weight_kg: 40 }), set({ reps: 8, weight_kg: 45 })];
    const best = bestOf(hist);
    expect(best.maxWeight).toBe(45);
    expect(personalRecords(set({ reps: 5, weight_kg: 47.5 }), best, true)).toEqual(['weight']);
    expect(personalRecords(set({ reps: 12, weight_kg: 45 }), best, true)).toEqual(['e1rm']);
    expect(personalRecords(set({ reps: 6, weight_kg: 45 }), best, true)).toEqual([]);
    expect(personalRecords(set({ reps: 5, weight_kg: 47.5 }), bestOf([]), false)).toEqual([]);
  });

  it('cardio: ritmo e recordes de distância e ritmo', () => {
    expect(pace({ duration_s: 1800, distance_m: 5000 })).toBe(360);
    expect(formatPace(360)).toBe(`6'00"/km`);
    const best = bestOf([set({ exercise_id: 'corrida', duration_s: 1800, distance_m: 5000 })]);
    expect(personalRecords(set({ duration_s: 1700, distance_m: 5000 }), best, true)).toEqual(['pace']);
    expect(personalRecords(set({ duration_s: 2500, distance_m: 6000 }), best, true)).toEqual(['distance']);
  });

  it('pré-preenche com a última sessão do exercício', () => {
    const h = [
      set({ session_id: 'a', date: '2026-11-01', reps: 10, weight_kg: 40 }),
      set({ session_id: 'b', date: '2026-11-05', reps: 8, weight_kg: 42 }),
      set({ session_id: 'b', date: '2026-11-05', reps: 8, weight_kg: 42 }),
      set({ session_id: 'c', date: '2026-11-06', exercise_id: 'agachamento', reps: 5, weight_kg: 80 }),
    ];
    expect(lastSessionSets(h, 'supino').map((s) => s.session_id)).toEqual(['b', 'b']);
    expect(lastSessionSets(h, 'remada')).toEqual([]);
    expect(progressByDay(h, 'supino').map((p) => [p.date, p.maxWeight, p.volume])).toEqual([
      ['2026-11-01', 40, 400],
      ['2026-11-05', 42, 672],
    ]);
  });

  it('frequência semanal e sequência de semanas', () => {
    const today = { year: 2026, month: 12, day: 2 }; // quarta; semana começa 30/11
    const dates = ['2026-11-16', '2026-11-18', '2026-11-20', '2026-11-23', '2026-11-25', '2026-11-27', '2026-12-01'];
    const r = weeklyFrequency(dates, today, 4, 3);
    expect(r.counts).toEqual([
      { week: '2026-11-09', count: 0 },
      { week: '2026-11-16', count: 3 },
      { week: '2026-11-23', count: 3 },
      { week: '2026-11-30', count: 1 },
    ]);
    expect(r.streak).toBe(2); // semana atual ainda em andamento não quebra
    expect(r.thisWeek).toBe(1);
  });

  it('fichas do dia', () => {
    const t = [{ id: 'A', weekdays: [1, 3] }, { id: 'B', weekdays: [2] }, { id: 'C', weekdays: null }];
    expect(templatesFor(t, '2026-12-02').map((x) => x.id)).toEqual(['A']);
  });
});
