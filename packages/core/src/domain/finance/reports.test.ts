import { describe, expect, it } from 'vitest';

import type { OverviewTx } from './overview.ts';
import { forecastBalance, incomeVsExpense, lastMonths, netWorthByMonth, type ReportTx, spendingByCategory } from './reports.ts';

const tx = (p: Partial<ReportTx> & Pick<ReportTx, 'amount_cents' | 'date'>): ReportTx => ({
  type: 'expense',
  category_id: null,
  recurring_rule_id: null,
  bill_id: null,
  installment_no: null,
  account_id: 'a',
  to_account_id: null,
  card_id: null,
  ...p,
});
const today = { year: 2026, month: 12, day: 10 };

describe('relatórios', () => {
  it('lastMonths atravessa o ano', () => {
    expect(lastMonths({ year: 2027, month: 2, day: 1 }, 4)).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
  });

  const txs = [
    tx({ type: 'income', amount_cents: 500_000, date: '2026-11-05' }),
    tx({ amount_cents: 100_000, date: '2026-11-10', category_id: 'mercado' }),
    tx({ amount_cents: 30_000, date: '2026-12-02', category_id: 'alim' }),
    tx({ amount_cents: 20_000, date: '2026-12-03', category_id: 'mercado', card_id: 'c', account_id: null }),
    tx({ amount_cents: 5_000, date: '2026-12-04' }),
    tx({ type: 'transfer', amount_cents: 99_999, date: '2026-12-05', to_account_id: 'b' }),
    tx({ type: 'card_payment', amount_cents: 10_000, date: '2026-12-06', card_id: 'c' }),
  ];

  it('receitas × despesas ignora transferências e pagamento de fatura', () => {
    expect(incomeVsExpense(txs, ['2026-11', '2026-12'])).toEqual([
      { month: '2026-11', income: 500_000, expense: 100_000, net: 400_000 },
      { month: '2026-12', income: 0, expense: 55_000, net: -55_000 },
    ]);
  });

  it('gasto por categoria soma subcategorias na principal', () => {
    const r = spendingByCategory(txs, [{ id: 'alim', parent_id: null }, { id: 'mercado', parent_id: 'alim' }], '2026-12');
    expect(r.map((x) => [x.categoryId, x.cents])).toEqual([['alim', 50_000], [null, 5_000]]);
  });

  it('patrimônio desconta a dívida do cartão e ignora transferências', () => {
    expect(netWorthByMonth(txs, 100_000, ['2026-11', '2026-12'])).toEqual([
      { month: '2026-11', cents: 500_000 },
      // contas: 500.000 − 30.000 − 5.000 − 10.000 = 455.000; cartão: 20.000 − 10.000 = 10.000
      { month: '2026-12', cents: 445_000 },
    ]);
  });

  it('previsão de 30 dias: contas, recorrências, fatura e ritmo', () => {
    const recent: OverviewTx[] = [tx({ amount_cents: 30_000, date: '2026-11-20' })]; // 1.000/dia
    const r = forecastBalance({
      today,
      startBalanceCents: 200_000,
      openBills: [
        { kind: 'payable', amount_cents: 50_000, due_date: '2026-12-05' }, // vencida: hoje
        { kind: 'receivable', amount_cents: 10_000, due_date: '2026-12-20' },
      ],
      recurring: [{ type: 'income', amount_cents: 300_000, day_of_month: 5, account_id: 'a', active: true, start_date: '2026-01-01', end_date: null, generated_until: '2026-12-05' }],
      cards: [{ id: 'c', closingDay: 3, dueDay: 15 }],
      statements: [{ card_id: 'c', statement_key: '2026-12', open_cents: 40_000 }],
      recentTx: recent,
      days: 30,
    });
    expect(r.paceCents).toBe(1_000);
    expect(r.points[0]).toEqual({ date: '2026-12-10', cents: 150_000 });
    expect(r.points.find((p) => p.date === '2026-12-15')!.cents).toBe(150_000 - 5_000 - 40_000);
    // 200.000 − 50.000 − 40.000 + 10.000 + 300.000 (05/01) − 30 × 1.000
    expect(r.endCents).toBe(390_000);
    expect(r.min.date).toBe('2027-01-04');
  });
});

describe('previsão: menor saldo', () => {
  it('considera o que entra hoje (não usa o saldo antes de hoje como mínimo)', () => {
    const r = forecastBalance({
      today,
      startBalanceCents: 100,
      openBills: [{ kind: 'receivable', amount_cents: 900, due_date: '2026-12-01' }],
      recurring: [],
      cards: [],
      statements: [],
      recentTx: [],
      days: 3,
    });
    expect(r.min).toEqual({ date: '2026-12-10', cents: 1_000 });
  });
});
