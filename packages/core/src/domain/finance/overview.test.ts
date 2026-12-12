import { describe, expect, it } from 'vitest';

import { civilToIso } from '../planner/time.ts';
import { budgetAlerts, financeAlerts } from './alerts.ts';
import { installmentRows } from './cards.ts';
import { pendingRecurrenceDates } from './recurrence.ts';
import { decodeStatementBytes } from './statement-import.ts';
import { annualMonthlyProvision, committedCardCents, financeOverview, monthAllocation, type OverviewTx } from './overview.ts';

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

describe('pendingRecurrenceDates', () => {
  it('gera do início até hoje, depois só o que falta', () => {
    const rule = { day_of_month: 31, start_date: '2026-10-15', end_date: null, generated_until: null };
    expect(pendingRecurrenceDates(rule, { year: 2026, month: 12, day: 2 }).map(civilToIso)).toEqual(['2026-10-31', '2026-11-30']);
    expect(pendingRecurrenceDates({ ...rule, generated_until: '2026-11-30' }, { year: 2026, month: 12, day: 31 }).map(civilToIso)).toEqual(['2026-12-31']);
    expect(pendingRecurrenceDates({ ...rule, generated_until: '2026-12-02' }, { year: 2026, month: 12, day: 2 })).toEqual([]);
  });
  it('respeita a data final', () => {
    const rule = { day_of_month: 5, start_date: '2026-01-01', end_date: '2026-02-10', generated_until: null };
    expect(pendingRecurrenceDates(rule, { year: 2026, month: 6, day: 1 }).map(civilToIso)).toEqual(['2026-01-05', '2026-02-05']);
  });
});

const norm = (s: string) => s.replace(/\s/g, ' ');

describe('financeAlerts', () => {
  const today = { year: 2026, month: 12, day: 7 };
  it('avisa N dias antes, no dia e no dia seguinte ao vencimento', () => {
    const out = financeAlerts(
      today,
      [
        { kind: 'payable', description: 'Aluguel', amount_cents: 180_000, due_date: '2026-12-10', remind_days_before: 3 },
        { kind: 'payable', description: 'Luz', amount_cents: 15_000, due_date: '2026-12-07', remind_days_before: 2 },
        { kind: 'receivable', description: 'Freela', amount_cents: 50_000, due_date: '2026-12-06', remind_days_before: null },
        { kind: 'payable', description: 'Água', amount_cents: 9_000, due_date: '2026-12-20', remind_days_before: 1 },
      ],
      [],
    );
    expect(out.map(norm)).toEqual([
      'Pagar Aluguel dia 10/12: R$ 1.800,00',
      'Pagar Luz hoje: R$ 150,00',
      'Freela (R$ 500,00) venceu ontem e não foi marcada como recebida',
    ]);
  });
  it('fatura: 3 dias antes e no dia, só com valor em aberto', () => {
    const card = { name: 'Nubank', closingDay: 3, dueDay: 10, openByKey: { '2026-12': 80_000 } };
    expect(financeAlerts(today, [], [card]).map(norm)).toEqual(['Fatura Nubank vence dia 10/12: R$ 800,00']);
    expect(financeAlerts({ ...today, day: 10 }, [], [card]).map(norm)).toEqual(['Fatura Nubank vence hoje: R$ 800,00']);
    expect(financeAlerts({ ...today, day: 10 }, [], [{ ...card, openByKey: { '2026-12': 0 } }])).toEqual([]);
  });
});

describe('financeOverview: recorrências', () => {
  it('ocorrências ainda não lançadas no mês entram como a pagar/receber; cartão e pausadas não', () => {
    const base = { day_of_month: 20, start_date: '2026-01-01', end_date: null, generated_until: '2026-11-20', active: true };
    const r = financeOverview({
      today,
      balancesCents: [100_000],
      cards: [],
      statements: [],
      openBills: [],
      transactions: [],
      categories: [],
      budgets: [],
      goals: [],
      recurring: [
        { ...base, type: 'expense', amount_cents: 5_000, account_id: 'a' },
        { ...base, type: 'income', amount_cents: 30_000, account_id: 'a' },
        { ...base, type: 'expense', amount_cents: 4_000, account_id: null },
        { ...base, type: 'expense', amount_cents: 7_000, account_id: 'a', active: false },
        { ...base, type: 'expense', amount_cents: 9_000, account_id: 'a', generated_until: '2026-12-20' },
      ],
    });
    expect(r.parts.payablesCents).toBe(5_000);
    expect(r.parts.receivablesCents).toBe(30_000);
    expect(r.availableCents).toBe(125_000);
  });
});

describe('decodeStatementBytes', () => {
  it('UTF-8 (com BOM) e Latin-1', () => {
    const utf8 = new Uint8Array([0xef, 0xbb, 0xbf, 0x50, 0xc3, 0xa3, 0x6f]); // "Pão"
    expect(decodeStatementBytes(utf8)).toBe('Pão');
    expect(decodeStatementBytes(new Uint8Array([0x50, 0xe3, 0x6f]))).toBe('Pão'); // Latin-1
    expect(decodeStatementBytes(new Uint8Array([0x93, 0x41, 0x94]))).toBe('“A”'); // Windows-1252
  });
});

describe('contas anuais e destino do dinheiro', () => {
  it('provisão mensal conta o mês atual até o vencimento', () => {
    const ipva = { name: 'IPVA', amount_cents: 252_000, due_month: 3, active: true };
    expect(annualMonthlyProvision(ipva, { month: 12 })).toBe(63_000); // dez, jan, fev, mar
    expect(annualMonthlyProvision(ipva, { month: 3 })).toBe(252_000); // vence este mês
    expect(annualMonthlyProvision(ipva, { month: 4 })).toBe(21_000); // abr→mar = 12 meses
    expect(annualMonthlyProvision({ ...ipva, active: false }, { month: 12 })).toBe(0);
  });
  it('fatias somam o total; Livre é o que sobra', () => {
    const a = monthAllocation(
      { parts: { accountsBalanceCents: 800_000, payablesCents: 185_000, cardDueCents: 179_440, receivablesCents: 200_000, goalsContributionCents: 60_000 }, projectedSpendCents: 150_000 },
      63_000,
    );
    expect(a.totalCents).toBe(1_000_000);
    expect(a.committedCents).toBe(637_440);
    expect(a.livreCents).toBe(362_560);
    expect(a.slices.reduce((s, x) => s + x.cents, 0)).toBe(a.totalCents);
  });
});

describe('budgetAlerts', () => {
  const b = (spent: number) => [{ categoryId: 'lazer', name: 'Lazer', limitCents: 40_000, spentCents: spent }];
  it('avisa em 85% e ao passar, uma vez cada no mês', () => {
    const a = budgetAlerts('2026-12', b(35_000), new Set());
    expect(a.lines.map(norm)).toEqual(['Lazer chegou em 88% do limite. Ainda cabem R$ 50,00']);
    expect(a.keys).toEqual(['2026-12:lazer:85']);
    expect(budgetAlerts('2026-12', b(36_000), new Set(a.keys)).lines).toEqual([]);
    const over = budgetAlerts('2026-12', b(46_000), new Set(a.keys));
    expect(over.lines.map(norm)).toEqual(['Lazer passou do limite: R$ 460,00 de R$ 400,00']);
    expect(budgetAlerts('2026-12', b(50_000), new Set([...a.keys, ...over.keys])).lines).toEqual([]);
    expect(budgetAlerts('2026-12', b(10_000), new Set()).lines).toEqual([]);
  });
});
