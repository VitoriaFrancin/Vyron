import { describe, expect, it } from 'vitest';

import { civilFromIso } from '../planner/time.ts';
import { bestOf, e1rm, formatPace, lastSessionSets, pace, personalRecords, progressByDay, rotationFor, rotationPlan, type SetLog, templatesFor, weeklyFrequency } from './workouts.ts';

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

describe('fila de treinos', () => {
  const tpl = [
    { id: 'a', weekdays: [1] },
    { id: 'b', weekdays: [3] },
    { id: 'c', weekdays: [5] },
  ];
  const fin = (template_id: string, local_date: string) => ({ template_id, local_date, finished_at: `${local_date}T10:00:00Z` });
  const d = (iso: string) => civilFromIso(iso);
  it('segue a sequência e remarca quando falta', () => {
    // seg 07/12: nada feito antes → sugere a
    expect(rotationPlan(tpl, [], d('2026-12-07')).suggest?.id).toBe('a');
    // faltou na segunda; terça 08/12 → ficou para trás, sugere a
    const tue = rotationPlan(tpl, [fin('c', '2026-12-04')], d('2026-12-08'));
    expect(tue.behind).toBe(true);
    expect(tue.suggest?.id).toBe('a');
    // fez a na terça; quarta sugere b
    expect(rotationPlan(tpl, [fin('c', '2026-12-04'), fin('a', '2026-12-08')], d('2026-12-09')).suggest?.id).toBe('b');
    // sábado depois de fazer c na sexta: nada
    expect(rotationPlan(tpl, [fin('c', '2026-12-11')], d('2026-12-12')).suggest).toBeNull();
    // feito hoje
    expect(rotationPlan(tpl, [fin('a', '2026-12-07')], d('2026-12-07')).doneToday?.id).toBe('a');
  });
  it('prevê os próximos dias', () => {
    const s = [fin('c', '2026-12-04')];
    const today = d('2026-12-08'); // terça, atrasada: a hoje
    expect(rotationFor(tpl, s, '2026-12-08', today)?.id).toBe('a');
    expect(rotationFor(tpl, s, '2026-12-09', today)?.id).toBe('b');
    expect(rotationFor(tpl, s, '2026-12-10', today)).toBeNull();
    expect(rotationFor(tpl, s, '2026-12-11', today)?.id).toBe('c');
    expect(rotationFor(tpl, s, '2026-12-14', today)?.id).toBe('a');
  });
});
