import { describe, expect, it } from 'vitest';

import { installmentRows } from './cards.ts';
import { committedCardCents, financeOverview, type OverviewTx } from './overview.ts';

const tx = (p: Partial<OverviewTx> & Pick<OverviewTx, 'amount_cents' | 'date'>): OverviewTx => ({
  type: 'expense',
  category_id: null,
  recurring_rule_id: null,
  bill_id: null,
  installment_no: null,
  ...p,
});
const today = { year: 2026, month: 12, day: 10 }; // 21 dias restantes

describe('financeOverview', () => {
  it('disponível desconta contas, fatura atual e metas; soma recebíveis do mês', () => {
    const r = financeOverview({
      today,
      balancesCents: [300_000, 50_000],
      cards: [{ id: 'c', closingDay: 3, dueDay: 10 }],
      statements: [
        { card_id: 'c', statement_key: '2026-12', open_cents: 80_000 }, // vence hoje
        { card_id: 'c', statement_key: '2027-01', open_cents: 20_000 }, // fatura aberta agora
        { card_id: 'c', statement_key: '2027-02', open_cents: 10_000 }, // parcela futura: fora
      ],
      openBills: [
        { kind: 'payable', amount_cents: 100_000, due_date: '2026-12-15' },
        { kind: 'payable', amount_cents: 99_999, due_date: '2027-01-05' }, // mês que vem: fora
        { kind: 'receivable', amount_cents: 40_000, due_date: '2026-12-20' },
      ],
      transactions: [],
      categories: [],
      budgets: [],
      goals: [{ monthly_plan_cents: 30_000, contributed_this_month_cents: 10_000 }],
    });
    // 350.000 − 100.000 − 100.000 + 40.000 − 20.000
    expect(r.availableCents).toBe(170_000);
    expect(r.projectedEndCents).toBe(170_000); // sem gasto variável
  });

  it('projeção usa só o gasto variável (ignora recorrência, conta e parcelas seguintes)', () => {
    const r = financeOverview({
      today,
      balancesCents: [100_000],
      cards: [],
      statements: [],
      openBills: [],
      transactions: [
        tx({ amount_cents: 10_000, date: '2026-12-05' }),
        tx({ amount_cents: 50_000, date: '2026-12-01', recurring_rule_id: 'r' }),
        tx({ amount_cents: 7_000, date: '2026-12-02', installment_no: 2 }),
        tx({ amount_cents: 99_000, date: '2026-12-20' }), // futuro: ignora
        tx({ amount_cents: 5_000, date: '2026-12-03', type: 'income' }),
      ],
      categories: [],
      budgets: [],
      goals: [],
    });
    expect(r.variableSpentCents).toBe(10_000);
    expect(r.projectedSpendCents).toBe(21_000); // 1.000/dia × 21
    expect(r.projectedEndCents).toBe(79_000);
  });

  it('limite da categoria principal inclui subcategorias; limite do mês prevalece', () => {
    const r = financeOverview({
      today,
      balancesCents: [0],
      cards: [],
      statements: [],
      openBills: [],
      transactions: [
        tx({ amount_cents: 30_000, date: '2026-12-02', category_id: 'mercado' }),
        tx({ amount_cents: 20_000, date: '2026-12-08', category_id: 'alim' }),
        tx({ amount_cents: 1_000, date: '2026-12-08', category_id: 'outra' }),
      ],
      categories: [
        { id: 'alim', parent_id: null },
        { id: 'mercado', parent_id: 'alim' },
        { id: 'outra', parent_id: null },
      ],
      budgets: [
        { category_id: 'alim', month: null, limit_cents: 40_000 },
        { category_id: 'alim', month: '2026-12', limit_cents: 80_000 },
      ],
      goals: [],
    });
    expect(r.budgets).toHaveLength(1);
    expect(r.budgets[0]).toMatchObject({ categoryId: 'alim', limitCents: 80_000, spentCents: 50_000, remainingCents: 30_000 });
    expect(r.budgets[0]!.overflowDay).toBe(16); // 5.000/dia, faltam 30.000 → 6 dias após o dia 10
  });

  it('fatura comprometida ignora valores quitados', () => {
    expect(committedCardCents([{ id: 'c', closingDay: 3, dueDay: 10 }], [{ card_id: 'c', statement_key: '2026-12', open_cents: -500 }], today)).toBe(0);
  });
});

describe('installmentRows', () => {
  it('datas mensais no dia da compra, ajustando fim de mês, com faturas consecutivas', () => {
    const rows = installmentRows({ closingDay: 3, dueDay: 10 }, { year: 2027, month: 1, day: 31 }, 10_000, 3);
    expect(rows.map((r) => [r.date, r.statement, r.cents])).toEqual([
      ['2027-01-31', '2027-02', 3_334],
      ['2027-02-28', '2027-03', 3_333],
      ['2027-03-31', '2027-04', 3_333],
    ]);
  });
});
