import { describe, expect, it } from 'vitest';

import { dueLabel, groupOpenTasks, taskInputSchema, type TaskLike } from './tasks.ts';

const today = { year: 2026, month: 12, day: 1 };
const t = (id: string, over: Partial<TaskLike> = {}): TaskLike => ({
  id,
  status: 'todo',
  priority: 0,
  due_date: null,
  due_time: null,
  sort_order: 0,
  created_at: '2026-11-01T00:00:00Z',
  ...over,
});

describe('taskInputSchema', () => {
  it('apara o título e aplica prioridade padrão', () => {
    expect(taskInputSchema.parse({ title: '  Pagar luz ' })).toMatchObject({ title: 'Pagar luz', priority: 0 });
  });
  it.each([
    [{ title: '' }, 'título vazio'],
    [{ title: 'x', due_time: '10:00' }, 'hora sem data'],
    [{ title: 'x', due_date: '2026-02-30' }, 'data inexistente'],
    [{ title: 'x', due_date: '2026-12-01', due_time: '25:00' }, 'hora inválida'],
    [{ title: 'x', priority: 4 }, 'prioridade fora da escala'],
    [{ title: 'x', project_id: 'abc' }, 'projeto com id inválido'],
  ] as [object, string][])('recusa %j (%s)', (input) => {
    expect(taskInputSchema.safeParse(input).success).toBe(false);
  });
});

describe('groupOpenTasks', () => {
  it('separa atrasadas, hoje, próximas e sem data; ignora concluídas', () => {
    const g = groupOpenTasks(
      [
        t('a', { due_date: '2026-11-29' }),
        t('b', { due_date: '2026-12-01' }),
        t('c', { due_date: '2026-12-05' }),
        t('d'),
        t('e', { due_date: '2026-12-01', status: 'done' }),
        t('f', { due_date: '2026-12-01', status: 'canceled' }),
      ],
      today,
    );
    expect([g.overdue, g.today, g.upcoming, g.someday].map((x) => x.map((y) => y.id))).toEqual([['a'], ['b'], ['c'], ['d']]);
  });
  it('ordena por prioridade e depois por hora', () => {
    const g = groupOpenTasks(
      [
        t('tarde', { due_date: '2026-12-01', due_time: '15:00' }),
        t('manha', { due_date: '2026-12-01', due_time: '09:00' }),
        t('alta', { due_date: '2026-12-01', due_time: '18:00', priority: 3 }),
      ],
      today,
    );
    expect(g.today.map((x) => x.id)).toEqual(['alta', 'manha', 'tarde']);
  });
});

describe('dueLabel', () => {
  it.each([
    ['2026-12-01', '14:00:00', 'Hoje 14:00'],
    ['2026-12-02', null, 'Amanhã'],
    ['2026-11-30', null, 'Atrasada desde ontem'],
    ['2026-11-28', null, 'Atrasada há 3 dias'],
    ['2026-12-25', null, '25/12'],
    ['2027-01-10', null, '10/01/2027'],
  ])('%s %s → %s', (date, time, expected) => {
    expect(dueLabel(date, time, today)).toBe(expected);
  });
});
