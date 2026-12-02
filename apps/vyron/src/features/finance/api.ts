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
      let q = supabase.from('financial_transactions').select(TX_COLS).is('deleted_at', null);
      if (filter?.cardId) q = q.eq('card_id', filter.cardId);
      if (filter?.statementKey) q = q.eq('statement_key', filter.statementKey);
      else q = q.gte('date', from).lte('date', to);
      const { data, error } = await q.order('date', { ascending: false }).order('created_at', { ascending: false }).limit(1000);
      if (error) throw error;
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
