import { describe, expect, it } from 'vitest';

import { canIBuy, detectRecurring, emergencyReserve, financeInsights } from './insights.ts';

const today = { year: 2026, month: 12, day: 16 };
const tx = (description: string, amount_cents: number, date: string, extra: object = {}) => ({ type: 'expense', description, amount_cents, date, recurring_rule_id: null, ...extra });
const norm = (s: string) => s.replace(/\s/g, ' ');

describe('insights', () => {
  it('detecta gasto que se repete em 3+ meses com valor parecido', () => {
    const r = detectRecurring(
      [
        tx('Netflix.com 123', 5590, '2026-09-10'),
        tx('NETFLIX.COM 456', 5590, '2026-10-10'),
        tx('Netflix.com 789', 5990, '2026-11-10'),
        tx('Mercado', 30000, '2026-09-02'),
        tx('Mercado', 9000, '2026-10-02'),
        tx('Mercado', 45000, '2026-11-02'), // valores muito diferentes: não é recorrente
        tx('Spotify', 2190, '2026-11-05'),
        tx('Spotify', 2190, '2026-12-05'), // só 2 meses
        tx('Academia', 9900, '2026-09-05', { recurring_rule_id: 'x' }),
        tx('Academia', 9900, '2026-10-05', { recurring_rule_id: 'x' }),
        tx('Academia', 9900, '2026-11-05', { recurring_rule_id: 'x' }), // já é recorrência
      ],
      today,
    );
    expect(r.map((x) => [x.key, x.months, x.avgCents])).toEqual([['netflix com', 3, 5723]]);
  });

  it('ordena por urgência e explica o que fazer', () => {
    const out = financeInsights({
      today,
      budgets: [
        { categoryId: 'l', name: 'Lazer', limitCents: 40000, spentCents: 46000, projectedCents: 60000, level: 'over' },
        { categoryId: 'a', name: 'Alimentação', limitCents: 100000, spentCents: 50000, projectedCents: 90000, level: 'ok' },
        { categoryId: 't', name: 'Transporte', limitCents: 20000, spentCents: 17500, projectedCents: 25000, level: 'warn' },
      ],
      goals: [{ id: 'g', name: 'Viagem', monthly_plan_cents: 30000, contributed_this_month_cents: 0 }],
      recurring: [],
      livreCents: 50000,
    });
    expect(out.map((i) => i.tone)).toEqual(['danger', 'warning', 'info', 'good']);
    expect(norm(out[0]!.detail)).toContain('R$ 460,00 de R$ 400,00, com 15 dias pela frente');
    expect(out[1]!.title).toBe('Transporte chegou em 88% do limite');
    expect(norm(out[2]!.title)).toBe('Guardar R$ 300,00 para Viagem');
  });

  it('posso comprar?', () => {
    expect(canIBuy({ priceCents: 38000, livreCents: 200000, daysLeft: 15 }).verdict).toBe('ok');
    expect(canIBuy({ priceCents: 38000, livreCents: 60000, daysLeft: 15 }).verdict).toBe('tight');
    expect(canIBuy({ priceCents: 38000, livreCents: 200000, daysLeft: 15, category: { name: 'Lazer', remainingCents: 10000 } })).toMatchObject({ verdict: 'tight' });
    expect(norm(canIBuy({ priceCents: 38000, livreCents: 30000, daysLeft: 15 }).reason)).toBe('Passa do que sobra no mês em R$ 80,00.');
  });

  it('reserva de emergência pelos gastos reais', () => {
    expect(emergencyReserve([400000, 350000, 300000], 735000)).toMatchObject({ avgMonthlyCents: 350000, targetCents: 2100000, missingCents: 1365000 });
    expect(emergencyReserve([0, 0], 0)).toBeNull();
  });
});
