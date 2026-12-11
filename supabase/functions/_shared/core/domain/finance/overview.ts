import { type AvailableInput, availableToSpend, type BudgetStatus, budgetStatus } from './budget.ts';
import { type CardCycle, statementFor } from './cards.ts';
import { pendingRecurrenceDates, type RecurringRuleTiming } from './recurrence.ts';
import { addDays, type CivilDate, civilToIso, daysInMonth } from '../planner/time.ts';

export type OverviewTx = {
  type: 'expense' | 'income' | 'transfer' | 'card_payment';
  amount_cents: number;
  date: string; // AAAA-MM-DD
  category_id: string | null;
  recurring_rule_id: string | null;
  bill_id: string | null;
  installment_no: number | null;
};
export type OverviewCard = CardCycle & { id: string };
export type OverviewStatement = { card_id: string; statement_key: string; open_cents: number };
export type OverviewBill = { kind: 'payable' | 'receivable'; amount_cents: number; due_date: string };
export type OverviewCategory = { id: string; parent_id: string | null };
export type OverviewBudget = { category_id: string; month: string | null; limit_cents: number };
export type OverviewRule = RecurringRuleTiming & { type: 'expense' | 'income'; amount_cents: number; account_id: string | null; active: boolean };
export type OverviewGoal = { monthly_plan_cents: number | null; contributed_this_month_cents: number };

export type OverviewInput = {
  today: CivilDate;
  balancesCents: number[];
  cards: OverviewCard[];
  statements: OverviewStatement[];
  openBills: OverviewBill[];
  /** Lançamentos do mês atual e do anterior (os demais são ignorados). */
  transactions: OverviewTx[];
  categories: OverviewCategory[];
  budgets: OverviewBudget[];
  goals: OverviewGoal[];
  /** Recorrências: as ocorrências do mês ainda não lançadas entram como a pagar/receber (só as de conta; as de cartão caem na fatura). */
  recurring?: OverviewRule[];
};

const monthKey = (d: CivilDate) => `${d.year}-${String(d.month).padStart(2, '0')}`;

/** Gasto "do dia a dia": despesa que não veio de recorrência, conta cadastrada ou parcela seguinte de compra parcelada. */
export const isVariableExpense = (t: OverviewTx) => t.type === 'expense' && !t.recurring_rule_id && !t.bill_id && (t.installment_no ?? 1) === 1;

/** Fatura considerada no disponível: tudo em aberto até a fatura que está aberta hoje (inclui vencidas). */
export function committedCardCents(cards: OverviewCard[], statements: OverviewStatement[], today: CivilDate): number {
  let total = 0;
  for (const c of cards) {
    const current = statementFor(c, today).key;
    for (const s of statements) if (s.card_id === c.id && s.statement_key <= current && s.open_cents > 0) total += s.open_cents;
  }
  return total;
}

export type BudgetLine = BudgetStatus & { categoryId: string };

/**
 * Visão do mês: quanto dá para gastar, quanto sobra no fim do mês no ritmo atual e a situação de cada limite por categoria.
 * Limite de uma categoria principal inclui as subcategorias. Limite do mês (AAAA-MM) prevalece sobre o fixo (month = null).
 */
export function financeOverview(input: OverviewInput) {
  const { today } = input;
  const month = monthKey(today);
  const lastMonthDate = addDays({ ...today, day: 1 }, -1);
  const lastMonth = monthKey(lastMonthDate);
  const monthEnd = civilToIso({ ...today, day: daysInMonth(today.year, today.month) });
  const todayIso = civilToIso(today);

  const thisMonthTx = input.transactions.filter((t) => t.date.startsWith(month) && t.date <= todayIso);
  const variableSpent = thisMonthTx.filter(isVariableExpense).reduce((s, t) => s + t.amount_cents, 0);
  const lastMonthVariable = input.transactions.filter((t) => t.date.startsWith(lastMonth) && isVariableExpense(t));
  const lastMonthDaily = lastMonthVariable.length
    ? lastMonthVariable.reduce((s, t) => s + t.amount_cents, 0) / daysInMonth(lastMonthDate.year, lastMonthDate.month)
    : null;

  const dueBills = input.openBills.filter((b) => b.due_date <= monthEnd);
  const monthEndCivil = { ...today, day: daysInMonth(today.year, today.month) };
  const recurringSum = (type: OverviewRule['type']) =>
    (input.recurring ?? [])
      .filter((r) => r.active && r.account_id && r.type === type)
      .reduce((s, r) => s + r.amount_cents * pendingRecurrenceDates(r, monthEndCivil).length, 0);
  const sum = (kind: OverviewBill['kind']) =>
    dueBills.filter((b) => b.kind === kind).reduce((s, b) => s + b.amount_cents, 0) + recurringSum(kind === 'payable' ? 'expense' : 'income');

  const parts: AvailableInput = {
    accountsBalanceCents: input.balancesCents.reduce((s, b) => s + b, 0),
    payablesCents: sum('payable'),
    cardDueCents: committedCardCents(input.cards, input.statements, today),
    receivablesCents: sum('receivable'),
    goalsContributionCents: input.goals.reduce((s, g) => s + Math.max(0, (g.monthly_plan_cents ?? 0) - g.contributed_this_month_cents), 0),
    variableSpentCents: variableSpent,
    lastMonthVariableDailyCents: lastMonthDaily,
  };

  // Limites: mensal prevalece sobre o fixo.
  const limits = new Map<string, number>();
  for (const b of input.budgets) if (b.month === null) limits.set(b.category_id, b.limit_cents);
  for (const b of input.budgets) if (b.month === month) limits.set(b.category_id, b.limit_cents);

  const parentOf = new Map(input.categories.map((c) => [c.id, c.parent_id]));
  const spentIn = (catId: string, txs: OverviewTx[]) =>
    txs.filter((t) => t.type === 'expense' && t.category_id && (t.category_id === catId || parentOf.get(t.category_id) === catId)).reduce((s, t) => s + t.amount_cents, 0);

  const budgets: BudgetLine[] = [...limits].map(([categoryId, limit]) => {
    const lastSpent = spentIn(categoryId, input.transactions.filter((t) => t.date.startsWith(lastMonth)));
    const lastDaily = lastSpent > 0 ? lastSpent / daysInMonth(lastMonthDate.year, lastMonthDate.month) : null;
    return { categoryId, ...budgetStatus(limit, spentIn(categoryId, thisMonthTx), today, lastDaily) };
  });
  budgets.sort((a, b) => b.spentCents / b.limitCents - a.spentCents / a.limitCents);

  return { ...availableToSpend(parts, today), parts, budgets, variableSpentCents: variableSpent };
}

// --- Destino do dinheiro do mês (barra "já tem destino") ---------------------------------------

export type AnnualExpense = { name: string; amount_cents: number; due_month: number; active: boolean };

/**
 * Quanto guardar por mês para uma conta anual: o valor dividido pelos meses até o vencimento,
 * contando o mês atual (março, estando em dezembro → dez, jan, fev, mar = 4 meses).
 * No mês do vencimento, guarda-se o valor inteiro que falta (aqui, simplificado: o valor ÷ 1).
 */
export function annualMonthlyProvision(e: AnnualExpense, today: { month: number }): number {
  if (!e.active || e.amount_cents <= 0) return 0;
  const months = ((e.due_month - today.month + 12) % 12) + 1;
  return Math.ceil(e.amount_cents / months);
}

export type Allocation = { key: 'fixas' | 'faturas' | 'anuais' | 'metas' | 'diaadia' | 'livre'; label: string; cents: number };

/**
 * Divide o dinheiro do mês (saldo das contas + o que ainda entra) entre os destinos já conhecidos e o que sobra (Livre).
 * A soma das fatias é sempre igual ao total; se faltar dinheiro, Livre fica negativo e é mostrado à parte.
 */
export function monthAllocation(
  ov: { parts: { accountsBalanceCents: number; payablesCents: number; cardDueCents: number; receivablesCents: number; goalsContributionCents: number }; projectedSpendCents: number },
  annualProvisionCents: number,
) {
  const total = ov.parts.accountsBalanceCents + ov.parts.receivablesCents;
  const slices: Allocation[] = [
    { key: 'fixas', label: 'Contas e fixas', cents: ov.parts.payablesCents },
    { key: 'faturas', label: 'Faturas e parcelas', cents: ov.parts.cardDueCents },
    { key: 'anuais', label: 'Contas anuais', cents: annualProvisionCents },
    { key: 'metas', label: 'Objetivos', cents: ov.parts.goalsContributionCents },
    { key: 'diaadia', label: 'Dia a dia previsto', cents: ov.projectedSpendCents },
  ];
  const committed = slices.reduce((s, x) => s + x.cents, 0);
  const livre = total - committed;
  return { totalCents: total, committedCents: committed, livreCents: livre, slices: [...slices, { key: 'livre' as const, label: 'Livre', cents: livre }] };
}
