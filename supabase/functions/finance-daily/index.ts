// Rotina de finanças (pg_cron, de hora em hora):
//  1. lança as recorrências que venceram (idempotente: índice único por recorrência + data);
//  2. às 9h no fuso de cada usuária, envia um único aviso com vencimentos (contas e faturas).
// Autenticação: header x-cron-secret conferido contra o Vault. Usa a service_role só aqui.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';

import { createClient } from '@supabase/supabase-js';

import { budgetAlerts, financeAlerts } from '../_shared/core/domain/finance/alerts.ts';
import { financeOverview } from '../_shared/core/domain/finance/overview.ts';
import { statementFor } from '../_shared/core/domain/finance/cards.ts';
import { pendingRecurrenceDates } from '../_shared/core/domain/finance/recurrence.ts';
import { civilToIso, toLocal, today } from '../_shared/core/domain/planner/time.ts';
import { sendPush } from '../_shared/fcm/fcm.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const ALERT_HOUR = 9;

type Rule = {
  id: string;
  user_id: string;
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
};

async function timezones(userIds: string[]) {
  if (!userIds.length) return new Map<string, string>();
  const { data } = await admin.from('profiles').select('id, timezone').in('id', userIds);
  return new Map((data ?? []).map((p) => [p.id as string, (p.timezone as string) ?? 'America/Sao_Paulo']));
}

async function generateRecurring(now: Date) {
  const { data: rules, error } = await admin
    .from('recurring_rules')
    .select('id, user_id, type, description, amount_cents, day_of_month, account_id, card_id, category_id, start_date, end_date, generated_until')
    .eq('active', true);
  if (error) throw new Error('recurring_rules');
  const tz = await timezones([...new Set((rules as Rule[]).map((r) => r.user_id))]);
  const { data: cards } = await admin.from('credit_cards').select('id, closing_day, due_day');
  const cardById = new Map((cards ?? []).map((c) => [c.id as string, c]));
  let created = 0;

  for (const r of rules as Rule[]) {
    const until = today(tz.get(r.user_id) ?? 'America/Sao_Paulo', now);
    const dates = pendingRecurrenceDates(r, until);
    if (!dates.length) continue;
    let ok = true;
    for (const d of dates) {
      const card = r.card_id ? cardById.get(r.card_id) : null;
      if (r.card_id && !card) {
        ok = false;
        break;
      }
      const { error: insErr } = await admin.from('financial_transactions').insert({
        user_id: r.user_id,
        type: r.type,
        amount_cents: r.amount_cents,
        description: r.description,
        date: civilToIso(d),
        account_id: r.account_id,
        card_id: r.card_id,
        statement_key: card ? statementFor({ closingDay: card.closing_day, dueDay: card.due_day }, d).key : null,
        category_id: r.category_id,
        recurring_rule_id: r.id,
      });
      if (insErr && insErr.code !== '23505') {
        console.error('finance-daily: recorrência', r.id, insErr.code);
        ok = false;
        break;
      }
      if (!insErr) created++;
    }
    // Só avança o marcador se tudo foi gravado; senão tenta de novo na próxima hora.
    if (ok) await admin.from('recurring_rules').update({ generated_until: civilToIso(dates[dates.length - 1]!) }).eq('id', r.id);
  }
  return created;
}

async function sendAlerts(now: Date) {
  const { data: devices } = await admin.from('push_tokens').select('user_id, token');
  const byUser = new Map<string, string[]>();
  for (const d of devices ?? []) byUser.set(d.user_id, [...(byUser.get(d.user_id) ?? []), d.token]);
  const tz = await timezones([...byUser.keys()]);
  let sent = 0;

  for (const [userId, tokens] of byUser) {
    const zone = tz.get(userId) ?? 'America/Sao_Paulo';
    if (toLocal(now, zone).hour !== ALERT_HOUR) continue;
    const t = today(zone, now);
    const month = civilToIso(t).slice(0, 7);
    const [bills, cards, statements, budgetRows, categories, monthTx, sentRows] = await Promise.all([
      admin.from('bills').select('kind, description, amount_cents, due_date, remind_days_before').eq('user_id', userId).is('paid_at', null).is('deleted_at', null),
      admin.from('credit_cards').select('id, name, closing_day, due_day').eq('user_id', userId).is('archived_at', null),
      admin.from('card_statements').select('card_id, statement_key, open_cents').eq('user_id', userId),
      admin.from('budgets').select('category_id, month, limit_cents').eq('user_id', userId),
      admin.from('financial_categories').select('id, parent_id, name').eq('user_id', userId),
      admin
        .from('financial_transactions')
        .select('type, amount_cents, date, category_id, recurring_rule_id, bill_id, installment_no')
        .eq('user_id', userId)
        .is('deleted_at', null)
        .gte('date', `${month}-01`)
        .lte('date', civilToIso(t)),
      admin.from('budget_alerts_sent').select('key').eq('user_id', userId).like('key', `${month}:%`),
    ]);
    const lines = financeAlerts(
      t,
      (bills.data ?? []).map((b) => ({ ...b, amount_cents: Number(b.amount_cents) })),
      (cards.data ?? []).map((c) => ({
        name: c.name,
        closingDay: c.closing_day,
        dueDay: c.due_day,
        openByKey: Object.fromEntries((statements.data ?? []).filter((s) => s.card_id === c.id).map((s) => [s.statement_key, Number(s.open_cents)])),
      })),
    );
    // Limites por categoria (mesma conta da tela: subcategorias somam na principal; limite do mês vale sobre o fixo).
    let budgetKeys: string[] = [];
    if (budgetRows.data?.length) {
      const ov = financeOverview({
        today: t,
        balancesCents: [],
        cards: [],
        statements: [],
        openBills: [],
        transactions: (monthTx.data ?? []).map((x) => ({ ...x, amount_cents: Number(x.amount_cents) })),
        categories: categories.data ?? [],
        budgets: budgetRows.data.map((b) => ({ ...b, limit_cents: Number(b.limit_cents) })),
        goals: [],
      });
      const names = new Map((categories.data ?? []).map((c) => [c.id as string, c.name as string]));
      const sent = new Set((sentRows.data ?? []).map((r) => r.key as string));
      const b = budgetAlerts(
        month,
        ov.budgets.map((x) => ({ categoryId: x.categoryId, name: names.get(x.categoryId) ?? 'Categoria', limitCents: x.limitCents, spentCents: x.spentCents })),
        sent,
      );
      lines.push(...b.lines);
      budgetKeys = b.keys;
    }
    if (!lines.length) continue;
    const body = lines.slice(0, 3).join('\n') + (lines.length > 3 ? `\n+${lines.length - 3} outros` : '');
    try {
      const results = await sendPush(tokens, { title: 'Vyron · finanças', body, channelId: 'lembretes', data: { type: 'finance' } });
      const dead = results.filter((x) => x.unregistered).map((x) => x.token);
      if (dead.length) await admin.from('push_tokens').delete().eq('user_id', userId).in('token', dead);
      if (results.some((x) => x.ok)) {
        sent++;
        // só marca como avisado se a notificação saiu
        if (budgetKeys.length) await admin.from('budget_alerts_sent').upsert(budgetKeys.map((key) => ({ user_id: userId, key })), { ignoreDuplicates: true });
      }
    } catch (e) {
      console.error('finance-daily: push', e instanceof Error ? e.message : e);
    }
  }
  return sent;
}

Deno.serve(async (req) => {
  const token = req.headers.get('x-cron-secret') ?? '';
  const { data: ok } = await admin.rpc('verify_cron_secret', { token });
  if (ok !== true) return json({ error: 'unauthorized' }, 401);
  const now = new Date();
  try {
    const created = await generateRecurring(now);
    const alerts = await sendAlerts(now);
    return json({ created, alerts });
  } catch (e) {
    console.error('finance-daily', e instanceof Error ? e.message : e);
    return json({ error: 'failed' }, 500);
  }
});
