import { describe, expect, it } from 'vitest';

import { localDaySummary } from './summary.ts';

describe('localDaySummary', () => {
  it('dia cheio', () => {
    expect(
      localDaySummary({
        name: 'Vitória',
        greeting: 'Bom dia',
        agenda: [{ title: 'Aniversário da mãe', time: null }, { title: 'Academia', time: '07:00' }],
        overdue: 2,
        tasksToday: ['Pagar luz', 'Ligar para o banco', 'Revisar relatório', 'Comprar pão'],
        habitsDue: 3,
        routines: ['Manhã', 'Noite'],
      }),
    ).toBe(
      'Bom dia, Vitória. Hoje você tem 2 compromissos, começando com Academia às 07:00. ' +
        '4 tarefas para hoje: Pagar luz, Ligar para o banco e Revisar relatório… 2 tarefas atrasadas pedindo atenção. ' +
        'No ritmo do dia: rotina Manhã e Noite e 3 hábitos.',
    );
  });
  it('dia livre', () => {
    expect(localDaySummary({ name: null, greeting: 'Boa noite', agenda: [], overdue: 0, tasksToday: [], habitsDue: 0, routines: [] })).toBe(
      'Boa noite. Sua agenda está livre hoje.',
    );
  });
});
