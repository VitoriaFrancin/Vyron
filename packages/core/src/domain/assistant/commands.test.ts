import { describe, expect, it } from 'vitest';

import { matchSource, parseCommand } from './commands.ts';

describe('comandos locais do Vyron', () => {
  it('resumo financeiro', () => {
    for (const s of ['Resumo financeiro', 'como estão minhas finanças?', 'quanto posso gastar', 'Finanças']) expect(parseCommand(s).kind).toBe('finance_summary');
  });
  it('meu dia', () => {
    expect(parseCommand('Meu dia')).toEqual({ kind: 'day_summary', when: 'today' });
    expect(parseCommand('o que tenho amanhã?')).toEqual({ kind: 'day_summary', when: 'tomorrow' });
  });
  it('água', () => {
    expect(parseCommand('bebi 300 ml')).toEqual({ kind: 'water', ml: 300 });
    expect(parseCommand('água 500')).toEqual({ kind: 'water', ml: 500 });
    expect(parseCommand('bebi 1,5 litro')).toEqual({ kind: 'water', ml: 1500 });
    expect(parseCommand('bebi 2 copos de água')).toEqual({ kind: 'water', ml: 500 });
    expect(parseCommand('bebi 300').kind).toBe('ai'); // sem "água" nem unidade: ambíguo
  });
  it('gasto', () => {
    expect(parseCommand('gastei 35,90 no mercado')).toEqual({ kind: 'expense', amountCents: 3590, description: 'Mercado', source: null });
    expect(parseCommand('Gastei R$ 1.200 com aluguel')).toMatchObject({ amountCents: 120000, description: 'Aluguel' });
    expect(parseCommand('paguei 12.50 de uber')).toMatchObject({ amountCents: 1250, description: 'Uber' });
    expect(parseCommand('gastei 40')).toMatchObject({ amountCents: 4000, description: 'Gasto' });
    expect(parseCommand('gastei 50 no mercado no nubank')).toEqual({ kind: 'expense', amountCents: 5000, description: 'Mercado', source: 'nubank' });
  });
  it('o resto vai para a IA', () => {
    expect(parseCommand('crie uma tarefa para amanhã: ligar para o banco')).toEqual({ kind: 'ai', text: 'crie uma tarefa para amanhã: ligar para o banco' });
  });
  it('casa conta/cartão pelo nome', () => {
    const items = [{ name: 'Nubank' }, { name: 'Itaú Uniclass Infinite Visa ·7163' }];
    expect(matchSource(items, 'itau 7163')?.name).toBe('Itaú Uniclass Infinite Visa ·7163');
    expect(matchSource(items, 'nubank')?.name).toBe('Nubank');
    expect(matchSource(items, 'inter')).toBeNull();
  });
});
