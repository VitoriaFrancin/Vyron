import { type CivilDate, daysInMonth } from '../planner/time.ts';

export type BudgetStatus = {
  limitCents: number;
  spentCents: number;
  remainingCents: number; // pode ser negativo (estourou)
  projectedCents: number; // gasto previsto no fim do mês no ritmo atual
  level: 'ok' | 'warn' | 'over';
  overflowDay: number | null; // dia em que estoura no ritmo atual (se for estourar)
};

/**
 * Ritmo diário de gasto variável. Nos primeiros 7 dias, mistura com a média diária do mês anterior
 * (quando houver) para uma compra grande no início não distorcer a previsão.
 */
export function dailyPace(spentCents: number, elapsedDays: number, lastMonthDailyCents?: number | null): number {
  const raw = elapsedDays > 0 ? spentCents / elapsedDays : 0;
  if (elapsedDays >= 7 || lastMonthDailyCents === null || lastMonthDailyCents === undefined) return raw;
  const w = elapsedDays / 7;
  return raw * w + lastMonthDailyCents * (1 - w);
}

export function budgetStatus(limitCents: number, spentCents: number, today: CivilDate, lastMonthDailyCents?: number | null): BudgetStatus {
  const total = daysInMonth(today.year, today.month);
  const pace = dailyPace(spentCents, today.day, lastMonthDailyCents);
  const projected = Math.round(spentCents + pace * (total - today.day));
  const ratio = limitCents > 0 ? spentCents / limitCents : 0;
  let overflowDay: number | null = null;
  if (spentCents >= limitCents) overflowDay = today.day;
  else if (projected > limitCents && pace > 0) overflowDay = Math.min(total, today.day + Math.ceil((limitCents - spentCents) / pace));
  return {
    limitCents,
    spentCents,
    remainingCents: limitCents - spentCents,
    projectedCents: projected,
    level: ratio >= 1 ? 'over' : ratio >= 0.8 || projected > limitCents ? 'warn' : 'ok',
    overflowDay,
  };
}

export type AvailableInput = {
  accountsBalanceCents: number; // saldo atual somado das contas
  payablesCents: number; // contas a pagar até o fim do mês, não pagas
  cardDueCents: number; // faturas que vencem até o fim do mês, em aberto
  receivablesCents: number; // a receber até o fim do mês (inclui recorrências de receita ainda não lançadas)
  goalsContributionCents: number; // aporte planejado no mês para metas, ainda não feito
  variableSpentCents: number; // gasto variável no mês até hoje (fora contas fixas/recorrências/faturas)
  lastMonthVariableDailyCents?: number | null;
};

/** Disponível para gastar e saldo previsto no fim do mês mantendo o ritmo de gasto variável. */
export function availableToSpend(input: AvailableInput, today: CivilDate) {
  const available = input.accountsBalanceCents - input.payablesCents - input.cardDueCents + input.receivablesCents - input.goalsContributionCents;
  const remainingDays = daysInMonth(today.year, today.month) - today.day;
  const pace = dailyPace(input.variableSpentCents, today.day, input.lastMonthVariableDailyCents);
  const projectedSpend = Math.round(pace * remainingDays);
  return {
    availableCents: available,
    perDayCents: remainingDays > 0 ? Math.floor(available / (remainingDays + 1)) : available,
    projectedSpendCents: projectedSpend,
    projectedEndCents: available - projectedSpend,
    remainingDays,
  };
}
