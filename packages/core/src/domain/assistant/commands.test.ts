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
    expect(parseCommand('gastei 35,90 no mercado')).toEqual({ kind: 'expense', items: [{ amountCents: 3590, description: 'Mercado', category: 'Mercado' }], source: null });
    expect(parseCommand('Gastei R$ 1.200 com aluguel')).toMatchObject({ items: [{ amountCents: 120000, description: 'Aluguel', category: 'Aluguel' }] });
    expect(parseCommand('paguei 12.50 de uber')).toMatchObject({ items: [{ amountCents: 1250, description: 'Uber', category: 'Aplicativo' }] });
    expect(parseCommand('gastei 40')).toMatchObject({ items: [{ amountCents: 4000, description: 'Gasto', category: null }] });
    expect(parseCommand('gastei 50 no mercado no nubank')).toEqual({ kind: 'expense', items: [{ amountCents: 5000, description: 'Mercado', category: 'Mercado' }], source: 'nubank' });
  });
  it('vários gastos numa frase', () => {
    expect(parseCommand('gastei 45 no almoço e 12 no uber')).toEqual({
      kind: 'expense',
      items: [
        { amountCents: 4500, description: 'Almoço', category: 'Restaurante' },
        { amountCents: 1200, description: 'Uber', category: 'Aplicativo' },
      ],
      source: null,
    });
    expect(parseCommand('gastei 10 na padaria, 30,50 na farmácia e 8 no ônibus no nubank')).toMatchObject({
      items: [{ amountCents: 1000, category: 'Padaria' }, { amountCents: 3050, category: 'Farmácia' }, { amountCents: 800, category: 'Transporte público' }],
      source: 'nubank',
    });
    // "pão e leite" não é outro gasto (não começa com número)
    expect(parseCommand('gastei 20 em pão e leite')).toMatchObject({ items: [{ amountCents: 2000, description: 'Pão e leite' }] });
  });
  it('posso comprar?', () => {
    expect(parseCommand('posso comprar um tênis de 380?')).toEqual({ kind: 'can_buy', item: 'Tênis', priceCents: 38000 });
    expect(parseCommand('Posso comprar fone por R$ 1.299,90')).toEqual({ kind: 'can_buy', item: 'Fone', priceCents: 129990 });
    expect(parseCommand('posso gastar 200 num jantar?')).toEqual({ kind: 'can_buy', item: 'Jantar', priceCents: 20000 });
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
