import {
  accountInputSchema,
  cardInputSchema,
  type CivilDate,
  civilFromIso,
  installmentRows,
  statementFor,
  type TransactionInput,
} from '@vyron/core';
import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { z } from 'zod';

import { supabase } from '@/lib/supabase';

export type Account = { id: string; name: string; kind: 'checking' | 'savings' | 'cash' | 'other'; opening_balance_cents: number };
export type AccountBalance = { account_id: string; name: string; balance_cents: number };
export type CreditCard = { id: string; name: string; closing_day: number; due_day: number; limit_cents: number | null };
export type CardStatementRow = { card_id: string; statement_key: string; purchases_cents: number; paid_cents: number; open_cents: number };
export type Category = { id: string; parent_id: string | null; kind: 'expense' | 'income'; name: string };
export type Budget = { id: string; category_id: string; month: string | null; limit_cents: number };
export type Transaction = {
  id: string;
  type: 'expense' | 'income' | 'transfer' | 'card_payment';
  amount_cents: number;
  description: string;
  date: string;
  account_id: string | null;
  to_account_id: string | null;
  card_id: string | null;
  statement_key: string | null;
  category_id: string | null;
  installment_plan_id: string | null;
  installment_no: number | null;
  recurring_rule_id: string | null;
  bill_id: string | null;
  tags: string[];
};
export type OpenBill = { id: string; kind: 'payable' | 'receivable'; description: string; amount_cents: number; due_date: string };
export type Goal = { id: string; name: string; target_cents: number; monthly_plan_cents: number | null };

const num = (v: unknown) => Number(v ?? 0);
const TX_COLS =
  'id, type, amount_cents, description, date, account_id, to_account_id, card_id, statement_key, category_id, installment_plan_id, installment_no, recurring_rule_id, bill_id, tags';
const normTx = (t: Transaction): Transaction => ({ ...t, amount_cents: num(t.amount_cents) });

/** Invalida tudo que depende de lançamentos (saldos, faturas, visão do mês). */
export const invalidateFinance = (qc: QueryClient) => qc.invalidateQueries({ queryKey: ['fin'] });

export function useAccounts() {
  return useQuery({
    queryKey: ['fin', 'accounts'],
    queryFn: async (): Promise<Account[]> => {
      const { data, error } = await supabase.from('financial_accounts').select('id, name, kind, opening_balance_cents').is('archived_at', null).order('created_at');
      if (error) throw error;
      return (data as Account[]).map((a) => ({ ...a, opening_balance_cents: num(a.opening_balance_cents) }));
    },
  });
}

export function useBalances() {
  return useQuery({
    queryKey: ['fin', 'balances'],
    queryFn: async (): Promise<AccountBalance[]> => {
      const { data, error } = await supabase.from('account_balances').select('account_id, name, balance_cents');
      if (error) throw error;
      return (data as AccountBalance[]).map((b) => ({ ...b, balance_cents: num(b.balance_cents) }));
    },
  });
}

export function useCards() {
  return useQuery({
    queryKey: ['fin', 'cards'],
    queryFn: async (): Promise<CreditCard[]> => {
      const { data, error } = await supabase.from('credit_cards').select('id, name, closing_day, due_day, limit_cents').is('archived_at', null).order('created_at');
      if (error) throw error;
      return (data as CreditCard[]).map((c) => ({ ...c, limit_cents: c.limit_cents === null ? null : num(c.limit_cents) }));
    },
  });
}

export function useStatements() {
  return useQuery({
    queryKey: ['fin', 'statements'],
    queryFn: async (): Promise<CardStatementRow[]> => {
      const { data, error } = await supabase.from('card_statements').select('card_id, statement_key, purchases_cents, paid_cents, open_cents').order('statement_key');
      if (error) throw error;
      return (data as CardStatementRow[]).map((s) => ({ ...s, purchases_cents: num(s.purchases_cents), paid_cents: num(s.paid_cents), open_cents: num(s.open_cents) }));
    },
  });
}

/** Categorias. Na primeira vez, cria as categorias iniciais (a função do banco não duplica). */
export function useCategories() {
  return useQuery({
    queryKey: ['fin', 'categories'],
    queryFn: async (): Promise<Category[]> => {
      const load = () => supabase.from('financial_categories').select('id, parent_id, kind, name').is('archived_at', null).order('name');
      let { data, error } = await load();
      if (error) throw error;
      if (!data?.length) {
        const seeded = await supabase.rpc('seed_financial_categories');
        if (seeded.error) throw seeded.error;
        ({ data, error } = await load());
        if (error) throw error;
      }
      return data as Category[];
    },
  });
}

export function useBudgets() {
  return useQuery({
    queryKey: ['fin', 'budgets'],
    queryFn: async (): Promise<Budget[]> => {
      const { data, error } = await supabase.from('budgets').select('id, category_id, month, limit_cents');
      if (error) throw error;
      return (data as Budget[]).map((b) => ({ ...b, limit_cents: num(b.limit_cents) }));
    },
  });
}

/** Lançamentos com data entre from e to (inclusive), mais recentes primeiro. */
export function useTransactions(from: string, to: string, filter?: { cardId?: string; statementKey?: string }) {
  return useQuery({
    queryKey: ['fin', 'tx', from, to, filter?.cardId ?? '', filter?.statementKey ?? ''],
    queryFn: async (): Promise<Transaction[]> => {
      // O servidor devolve no máximo 1.000 linhas por pedido: busca em páginas.
      const out: Transaction[] = [];
      for (let page = 0; page < 20; page++) {
        let q = supabase.from('financial_transactions').select(TX_COLS).is('deleted_at', null);
        if (filter?.cardId) q = q.eq('card_id', filter.cardId);
        if (filter?.statementKey) q = q.eq('statement_key', filter.statementKey);
        else q = q.gte('date', from).lte('date', to);
        const { data, error } = await q
          .order('date', { ascending: false })
          .order('created_at', { ascending: false })
          .order('id')
          .range(page * 1000, page * 1000 + 999);
        if (error) throw error;
        out.push(...(data as Transaction[]));
        if (data.length < 1000) break;
      }
      const data = out;
      return (data as Transaction[]).map(normTx);
    },
  });
}

export function useOpenBills() {
  return useQuery({
    queryKey: ['fin', 'bills', 'open'],
    queryFn: async (): Promise<OpenBill[]> => {
      const { data, error } = await supabase
        .from('bills')
        .select('id, kind, description, amount_cents, due_date')
        .is('paid_at', null)
        .is('deleted_at', null)
        .order('due_date');
      if (error) throw error;
      return (data as OpenBill[]).map((b) => ({ ...b, amount_cents: num(b.amount_cents) }));
    },
  });
}

/** Metas com plano mensal e quanto já foi aportado no mês. */
export function useGoalsThisMonth(monthStart: string, monthEnd: string) {
  return useQuery({
    queryKey: ['fin', 'goals', monthStart],
    queryFn: async () => {
      const goals = await supabase.from('savings_goals').select('id, name, target_cents, monthly_plan_cents').is('archived_at', null);
      if (goals.error) throw goals.error;
      const contrib = await supabase.from('goal_contributions').select('goal_id, amount_cents').gte('date', monthStart).lte('date', monthEnd);
      if (contrib.error) throw contrib.error;
      return (goals.data as Goal[]).map((g) => ({
        ...g,
        monthly_plan_cents: g.monthly_plan_cents === null ? null : num(g.monthly_plan_cents),
        contributed_this_month_cents: (contrib.data ?? []).filter((c) => c.goal_id === g.id).reduce((s, c) => s + num(c.amount_cents), 0),
      }));
    },
  });
}

// --- Escritas ---------------------------------------------------------------------------------

export function useSaveAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string | null; input: z.input<typeof accountInputSchema> }) => {
      const row = accountInputSchema.parse(input);
      const { error } = id ? await supabase.from('financial_accounts').update(row).eq('id', id) : await supabase.from('financial_accounts').insert(row);
      if (error) throw error;
    },
    onSuccess: () => invalidateFinance(qc),
  });
}

export function useSaveCard() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string | null; input: z.input<typeof cardInputSchema> }) => {
      const row = cardInputSchema.parse(input);
      const { error } = id ? await supabase.from('credit_cards').update(row).eq('id', id) : await supabase.from('credit_cards').insert(row);
      if (error) throw error;
    },
    onSuccess: () => invalidateFinance(qc),
  });
}

export function useArchive(table: 'financial_accounts' | 'credit_cards') {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from(table).update({ archived_at: new Date().toISOString() }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => invalidateFinance(qc),
  });
}

/** Grava um lançamento já validado. No cartão, calcula a fatura; parcelado vai inteiro numa transação do banco. */
export function useCreateTransaction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ input, card }: { input: TransactionInput; card: CreditCard | null }) => {
      const purchase: CivilDate = civilFromIso(input.date);
      if (card && input.installments > 1) {
        const rows = installmentRows({ closingDay: card.closing_day, dueDay: card.due_day }, purchase, input.amount_cents, input.installments);
        const { error } = await supabase.rpc('create_card_installments', {
          p_card_id: card.id,
          p_description: input.description,
          p_total_cents: input.amount_cents,
          p_purchase_date: input.date,
          p_category_id: input.category_id ?? null,
          p_tags: input.tags,
          p_notes: input.notes ?? null,
          p_rows: rows,
        });
        if (error) throw error;
        return;
      }
      const { error } = await supabase.from('financial_transactions').insert({
        type: input.type,
        amount_cents: input.amount_cents,
        description: input.description,
        date: input.date,
        account_id: card ? null : input.account_id,
        to_account_id: input.type === 'transfer' ? input.to_account_id : null,
        card_id: card?.id ?? null,
        statement_key: card ? statementFor({ closingDay: card.closing_day, dueDay: card.due_day }, purchase).key : null,
        category_id: input.type === 'transfer' ? null : (input.category_id ?? null),
        tags: input.tags,
        notes: input.notes ?? null,
      });
      if (error) throw error;
    },
    onSuccess: () => invalidateFinance(qc),
  });
}

/** Exclui um lançamento (exclusão lógica). Parcela exclui a compra inteira. */
export function useDeleteTransaction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (t: Pick<Transaction, 'id' | 'installment_plan_id'>) => {
      const now = new Date().toISOString();
      const q = supabase.from('financial_transactions').update({ deleted_at: now });
      const { error } = t.installment_plan_id ? await q.eq('installment_plan_id', t.installment_plan_id) : await q.eq('id', t.id);
      if (error) throw error;
    },
    onSuccess: () => invalidateFinance(qc),
  });
}

/** Registra o pagamento de uma fatura (só registro: nada é movimentado no banco de verdade). */
export function usePayStatement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (p: { cardId: string; cardName: string; statementKey: string; accountId: string; amountCents: number; date: string }) => {
      const { error } = await supabase.from('financial_transactions').insert({
        type: 'card_payment',
        amount_cents: p.amountCents,
        description: `Fatura ${p.cardName} ${p.statementKey.slice(5)}/${p.statementKey.slice(0, 4)}`,
        date: p.date,
        account_id: p.accountId,
        card_id: p.cardId,
        statement_key: p.statementKey,
      });
      if (error) throw error;
    },
    onSuccess: () => invalidateFinance(qc),
  });
}

/** Define (ou remove, com null) o limite fixo mensal de uma categoria. */
export function useSetBudget() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ categoryId, limitCents, existingId }: { categoryId: string; limitCents: number | null; existingId: string | null }) => {
      const { error } =
        limitCents === null
          ? existingId
            ? await supabase.from('budgets').delete().eq('id', existingId)
            : { error: null }
          : existingId
            ? await supabase.from('budgets').update({ limit_cents: limitCents }).eq('id', existingId)
            : await supabase.from('budgets').insert({ category_id: categoryId, month: null, limit_cents: limitCents });
      if (error) throw error;
    },
    onSuccess: () => invalidateFinance(qc),
  });
}

// --- Contas a pagar/receber -------------------------------------------------------------------

export type Bill = OpenBill & { category_id: string | null; remind_days_before: number | null; paid_at: string | null; account_id: string | null };
export type BillInput = {
  kind: 'payable' | 'receivable';
  description: string;
  amount_cents: number;
  due_date: string;
  category_id: string | null;
  remind_days_before: number | null;
};

/** Contas em aberto + as quitadas nos últimos 60 dias. */
export function useBills() {
  return useQuery({
    queryKey: ['fin', 'bills', 'all'],
    queryFn: async (): Promise<Bill[]> => {
      const since = new Date(Date.now() - 60 * 86400_000).toISOString();
      const { data, error } = await supabase
        .from('bills')
        .select('id, kind, description, amount_cents, due_date, category_id, remind_days_before, paid_at, account_id')
        .is('deleted_at', null)
        .or(`paid_at.is.null,paid_at.gte.${since}`)
        .order('due_date');
      if (error) throw error;
      return (data as Bill[]).map((b) => ({ ...b, amount_cents: num(b.amount_cents) }));
    },
  });
}

export function useSaveBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string | null; input: BillInput }) => {
      const { error } = id ? await supabase.from('bills').update(input).eq('id', id) : await supabase.from('bills').insert(input);
      if (error) throw error;
    },
    onSuccess: () => invalidateFinance(qc),
  });
}

export function useDeleteBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('bills').update({ deleted_at: new Date().toISOString() }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => invalidateFinance(qc),
  });
}

export function usePayBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (p: { billId: string; accountId: string; date: string; amountCents: number }) => {
      const { error } = await supabase.rpc('pay_bill', { p_bill_id: p.billId, p_account_id: p.accountId, p_date: p.date, p_amount_cents: p.amountCents });
      if (error) throw error;
    },
    onSuccess: () => invalidateFinance(qc),
  });
}

export function useUnpayBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (billId: string) => {
      const { error } = await supabase.rpc('unpay_bill', { p_bill_id: billId });
      if (error) throw error;
    },
    onSuccess: () => invalidateFinance(qc),
  });
}

// --- Recorrências -----------------------------------------------------------------------------

export type RecurringRule = {
  id: string;
  type: 'expense' | 'income';
  description: string;
  amount_cents: number;
  day_of_month: number;
  account_id: string | null;
  card_id: string | null;
  category_id: string | null;
  start_date: string;
  end_date: string | null;
  generated_until: string | null;
  active: boolean;
  subscription: boolean;
};
export type RecurringInput = Omit<RecurringRule, 'id' | 'generated_until' | 'active'>;

export function useRecurring() {
  return useQuery({
    queryKey: ['fin', 'recurring'],
    queryFn: async (): Promise<RecurringRule[]> => {
      const { data, error } = await supabase
        .from('recurring_rules')
        .select('id, type, description, amount_cents, day_of_month, account_id, card_id, category_id, start_date, end_date, generated_until, active, subscription')
        .order('day_of_month');
      if (error) throw error;
      return (data as RecurringRule[]).map((r) => ({ ...r, amount_cents: num(r.amount_cents) }));
    },
  });
}

export function useSaveRecurring() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string | null; input: RecurringInput }) => {
      const { error } = id ? await supabase.from('recurring_rules').update(input).eq('id', id) : await supabase.from('recurring_rules').insert(input);
      if (error) throw error;
    },
    onSuccess: () => invalidateFinance(qc),
  });
}

export function useSetRecurringActive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      const { error } = await supabase.from('recurring_rules').update({ active }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => invalidateFinance(qc),
  });
}

/** Remove a recorrência. Os lançamentos já gerados ficam (perdem só o vínculo). */
export function useDeleteRecurring() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('recurring_rules').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => invalidateFinance(qc),
  });
}

// --- Metas ------------------------------------------------------------------------------------

export type GoalDetail = Goal & { deadline: string | null; saved_cents: number; contributions: { id: string; amount_cents: number; date: string }[] };

export function useGoals() {
  return useQuery({
    queryKey: ['fin', 'goals', 'all'],
    queryFn: async (): Promise<GoalDetail[]> => {
      const { data, error } = await supabase
        .from('savings_goals')
        .select('id, name, target_cents, monthly_plan_cents, deadline, goal_contributions(id, amount_cents, date)')
        .is('archived_at', null)
        .order('created_at');
      if (error) throw error;
      return (data ?? []).map((g) => {
        const contributions = ((g.goal_contributions ?? []) as { id: string; amount_cents: number; date: string }[])
          .map((c) => ({ ...c, amount_cents: num(c.amount_cents) }))
          .sort((a, b) => b.date.localeCompare(a.date));
        return {
          id: g.id,
          name: g.name,
          target_cents: num(g.target_cents),
          monthly_plan_cents: g.monthly_plan_cents === null ? null : num(g.monthly_plan_cents),
          deadline: g.deadline,
          contributions,
          saved_cents: contributions.reduce((s, c) => s + c.amount_cents, 0),
        };
      });
    },
  });
}

export function useSaveGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string | null; input: { name: string; target_cents: number; deadline: string | null; monthly_plan_cents: number | null } }) => {
      const { error } = id ? await supabase.from('savings_goals').update(input).eq('id', id) : await supabase.from('savings_goals').insert(input);
      if (error) throw error;
    },
    onSuccess: () => invalidateFinance(qc),
  });
}

export function useArchiveGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('savings_goals').update({ archived_at: new Date().toISOString() }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => invalidateFinance(qc),
  });
}

export function useAddContribution() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (p: { goalId: string; amountCents: number; date: string; fromAccount: string | null; toAccount: string | null }) => {
      const { error } = await supabase.rpc('add_goal_contribution', {
        p_goal_id: p.goalId,
        p_amount_cents: p.amountCents,
        p_date: p.date,
        p_from_account: p.fromAccount,
        p_to_account: p.toAccount,
      });
      if (error) throw error;
    },
    onSuccess: () => invalidateFinance(qc),
  });
}

/** Troca a categoria de um lançamento (numa compra parcelada, de todas as parcelas). */
export function useSetTransactionCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ tx, categoryId }: { tx: Pick<Transaction, 'id' | 'installment_plan_id'>; categoryId: string | null }) => {
      const q = supabase.from('financial_transactions').update({ category_id: categoryId });
      const { error } = tx.installment_plan_id ? await q.eq('installment_plan_id', tx.installment_plan_id) : await q.eq('id', tx.id);
      if (error) throw error;
    },
    onSuccess: () => invalidateFinance(qc),
  });
}

// --- Contas anuais ----------------------------------------------------------------------------

export type AnnualExpense = { id: string; name: string; amount_cents: number; due_month: number; category_id: string | null; active: boolean };

export function useAnnualExpenses() {
  return useQuery({
    queryKey: ['fin', 'annual'],
    queryFn: async (): Promise<AnnualExpense[]> => {
      const { data, error } = await supabase.from('annual_expenses').select('id, name, amount_cents, due_month, category_id, active').order('due_month');
      if (error) throw error;
      return (data as AnnualExpense[]).map((a) => ({ ...a, amount_cents: num(a.amount_cents) }));
    },
  });
}

export function useSaveAnnual() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string | null; input: Omit<AnnualExpense, 'id'> }) => {
      const { error } = id ? await supabase.from('annual_expenses').update(input).eq('id', id) : await supabase.from('annual_expenses').insert(input);
      if (error) throw error;
    },
    onSuccess: () => invalidateFinance(qc),
  });
}

export function useDeleteAnnual() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('annual_expenses').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => invalidateFinance(qc),
  });
}

export type InstallmentPlan = {
  id: string;
  card_id: string;
  description: string;
  total_cents: number;
  installments: number;
  purchase_date: string;
  financial_transactions: { installment_no: number; statement_key: string; amount_cents: number }[];
};

/** Compras parceladas no cartão, com as parcelas lançadas. */
export function useInstallmentPlans() {
  return useQuery({
    queryKey: ['fin', 'installment_plans'],
    queryFn: async (): Promise<InstallmentPlan[]> => {
      const { data, error } = await supabase
        .from('installment_plans')
        .select('id, card_id, description, total_cents, installments, purchase_date, financial_transactions(installment_no, statement_key, amount_cents)')
        .order('purchase_date', { ascending: false });
      if (error) throw error;
      return (data as InstallmentPlan[]).map((p) => ({
        ...p,
        total_cents: num(p.total_cents),
        financial_transactions: p.financial_transactions.map((t) => ({ ...t, amount_cents: num(t.amount_cents) })),
      }));
    },
  });
}

/** Quanto cada recorrência já lançou (soma dos lançamentos gerados por ela). */
export function useRecurringSpent() {
  return useQuery({
    queryKey: ['fin', 'recurring_spent'],
    queryFn: async (): Promise<Map<string, { cents: number; count: number }>> => {
      const { data, error } = await supabase
        .from('financial_transactions')
        .select('recurring_rule_id, amount_cents')
        .not('recurring_rule_id', 'is', null)
        .is('deleted_at', null);
      if (error) throw error;
      const out = new Map<string, { cents: number; count: number }>();
      for (const t of data as { recurring_rule_id: string; amount_cents: number }[]) {
        const cur = out.get(t.recurring_rule_id) ?? { cents: 0, count: 0 };
        out.set(t.recurring_rule_id, { cents: cur.cents + num(t.amount_cents), count: cur.count + 1 });
      }
      return out;
    },
  });
}
