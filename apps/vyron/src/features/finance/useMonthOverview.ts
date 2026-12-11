import { addDays, annualMonthlyProvision, civilToIso, daysInMonth, financeOverview, monthAllocation, today as todayIn } from '@vyron/core';

import { useProfile } from '@/features/profile/useProfile';

import {
  useAccounts,
  useAnnualExpenses,
  useBalances,
  useBudgets,
  useCards,
  useCategories,
  useGoalsThisMonth,
  useOpenBills,
  useRecurring,
  useStatements,
  useTransactions,
} from './api';

/**
 * Visão do mês usada na aba Finanças e no assistente: um único lugar busca os dados e faz as contas
 * (disponível, previsão, limites, contas anuais e o "Livre" com o destino de cada real).
 */
export function useMonthOverview() {
  const tz = useProfile().data?.timezone ?? 'America/Sao_Paulo';
  const today = todayIn(tz);
  const monthStart = civilToIso({ ...today, day: 1 });
  const monthEnd = civilToIso({ ...today, day: daysInMonth(today.year, today.month) });
  const lastMonthStart = civilToIso({ ...addDays({ ...today, day: 1 }, -1), day: 1 });

  const queries = {
    accounts: useAccounts(),
    balances: useBalances(),
    recurring: useRecurring(),
    cards: useCards(),
    statements: useStatements(),
    bills: useOpenBills(),
    tx: useTransactions(lastMonthStart, monthEnd),
    categories: useCategories(),
    budgets: useBudgets(),
    goals: useGoalsThisMonth(monthStart, monthEnd),
    annual: useAnnualExpenses(),
  };
  const all = Object.values(queries);
  const loading = all.some((q) => q.isPending);
  const error = all.some((q) => q.isError);
  const refetch = () => all.forEach((q) => void q.refetch());
  if (loading || error) return { loading, error, refetch, today, queries, data: null };

  const q = queries;
  const savings = new Set(q.accounts.data!.filter((a) => a.kind === 'savings').map((a) => a.id));
  const ov = financeOverview({
    today,
    balancesCents: q.balances.data!.filter((b) => !savings.has(b.account_id)).map((b) => b.balance_cents),
    cards: q.cards.data!.map((c) => ({ id: c.id, closingDay: c.closing_day, dueDay: c.due_day })),
    statements: q.statements.data!,
    openBills: q.bills.data!,
    transactions: q.tx.data!,
    categories: q.categories.data!,
    budgets: q.budgets.data!,
    goals: q.goals.data!,
    recurring: q.recurring.data!,
  });
  const annualProvision = q.annual.data!.reduce((s, e) => s + annualMonthlyProvision(e, today), 0);
  const allocation = monthAllocation(ov, annualProvision);
  const remainingDays = daysInMonth(today.year, today.month) - today.day + 1;
  return {
    loading,
    error,
    refetch,
    today,
    queries,
    data: {
      ov,
      allocation,
      annualProvision,
      savingsIds: savings,
      livrePerDayCents: allocation.livreCents > 0 ? Math.floor(allocation.livreCents / remainingDays) : 0,
      hasSetup: q.balances.data!.length > 0 || q.cards.data!.length > 0,
    },
  };
}
