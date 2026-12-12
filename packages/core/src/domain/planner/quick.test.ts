import { describe, expect, it } from 'vitest';

import { parseQuickTask } from './quick.ts';

const today = { year: 2026, month: 12, day: 12 }; // sábado
const p = (s: string, def: string | null = '2026-12-12') => {
  const r = parseQuickTask(s, today, def);
  return [r.title, r.due_date, r.due_time, r.priority];
};

describe('parseQuickTask', () => {
  it('amanhã, hoje e hora', () => {
    expect(p('Dentista amanhã 15h')).toEqual(['Dentista', '2026-12-13', '15:00', 0]);
    expect(p('ligar pro banco hoje às 9:30')).toEqual(['ligar pro banco', '2026-12-12', '09:30', 0]);
    expect(p('reunião às 14')).toEqual(['reunião', '2026-12-12', '14:00', 0]);
    expect(p('treino 18h30 depois de amanhã')).toEqual(['treino', '2026-12-14', '18:30', 0]);
  });
  it('dia da semana vai para a próxima ocorrência', () => {
    expect(p('reunião sexta 10h')).toEqual(['reunião', '2026-12-18', '10:00', 0]);
    expect(p('feira no sábado')).toEqual(['feira', '2026-12-19', null, 0]); // hoje é sábado: o próximo
    expect(p('entregar relatório segunda-feira')).toEqual(['entregar relatório', '2026-12-14', null, 0]);
  });
  it('datas', () => {
    expect(p('pagar luz dia 20')).toEqual(['pagar luz', '2026-12-20', null, 0]);
    expect(p('IPVA dia 5')).toEqual(['IPVA', '2027-01-05', null, 0]); // dia 5 já passou
    expect(p('prova 12/01')).toEqual(['prova', '2027-01-12', null, 0]);
    expect(p('aniversário dia 3 de março')).toEqual(['aniversário', '2027-03-03', null, 0]);
  });
  it('prioridade e texto sem data', () => {
    expect(p('pagar boleto !!')).toEqual(['pagar boleto', '2026-12-12', null, 2]);
    expect(p('urgente: renovar CNH')).toEqual(['renovar CNH', '2026-12-12', null, 3]);
    expect(p('comprar pão', null)).toEqual(['comprar pão', null, null, 0]);
    expect(p('ler 10 páginas')).toEqual(['ler 10 páginas', '2026-12-12', null, 0]); // "10" sem h não é hora
  });
});
