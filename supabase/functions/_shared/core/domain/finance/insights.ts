import { formatBRL } from '../money/money.ts';
import { addDays, type CivilDate, civilToIso, daysInMonth } from '../planner/time.ts';

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[\d*#/.-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export type RecurringCandidate = { key: string; description: string; avgCents: number; months: number; yearlyCents: number; lastDate: string };

/**
 * Gastos que se repetem todo mês e ainda não viraram recorrência (assinaturas, mensalidades).
 * Critério: mesma descrição (sem números), em ≥ 3 meses distintos dos últimos 4, valores parecidos (±15% da mediana).
 */
export function detectRecurring(
  txs: { type: string; description: string; amount_cents: number; date: string; recurring_rule_id: string | null; installment_plan_id?: string | null }[],
  today: CivilDate,
  ignoreKeys: string[] = [],
): RecurringCandidate[] {
  const since = civilToIso(addDays(today, -125));
  const groups = new Map<string, typeof txs>();
  for (const t of txs) {
    if (t.type !== 'expense' || t.recurring_rule_id || t.installment_plan_id || t.date < since) continue;
    const key = fold(t.description);
    if (key.length < 3 || ignoreKeys.includes(key)) continue;
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }
  const out: RecurringCandidate[] = [];
  for (const [key, list] of groups) {
    const months = new Set(list.map((t) => t.date.slice(0, 7)));
    if (months.size < 3) continue;
    const sorted = list.map((t) => t.amount_cents).sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)]!;
    if (!sorted.every((v) => Math.abs(v - median) <= median * 0.15)) continue;
    const avg = Math.round(sorted.reduce((s, v) => s + v, 0) / sorted.length);
    const last = list.reduce((a, b) => (b.date > a.date ? b : a));
    out.push({ key, description: last.description, avgCents: avg, months: months.size, yearlyCents: avg * 12, lastDate: last.date });
  }
  return out.sort((a, b) => b.yearlyCents - a.yearlyCents);
}

export type Insight = {
  id: string; // estável no mês (para "foi pontual" não voltar a aparecer)
  tone: 'danger' | 'warning' | 'info' | 'good';
  title: string;
  detail: string;
  action?: { kind: 'budgets' | 'goals' | 'recurring' | 'transactions'; label: string };
};

/** O que pede atenção agora, em ordem de urgência, com o que fazer. Sem IA: regras sobre os seus números. */
export function financeInsights(input: {
  today: CivilDate;
  budgets: { categoryId: string; name: string; limitCents: number; spentCents: number; projectedCents: number; level: 'ok' | 'warn' | 'over' }[];
  goals: { id: string; name: string; monthly_plan_cents: number | null; contributed_this_month_cents: number }[];
  recurring: RecurringCandidate[];
  livreCents: number;
}): Insight[] {
  const { today } = input;
  const month = civilToIso(today).slice(0, 7);
  const daysLeft = daysInMonth(today.year, today.month) - today.day;
  const out: Insight[] = [];
  for (const b of input.budgets) {
    if (b.spentCents > b.limitCents) {
      out.push({
        id: `${month}:over:${b.categoryId}`,
        tone: 'danger',
        title: `${b.name} passou do limite`,
        detail: `${formatBRL(b.spentCents)} de ${formatBRL(b.limitCents)}${daysLeft ? `, com ${daysLeft} dia${daysLeft === 1 ? '' : 's'} pela frente` : ''}. O ideal é não gastar mais nada nela este mês.`,
        action: { kind: 'budgets', label: 'Ajustar limite' },
      });
    } else if (b.spentCents >= b.limitCents * 0.85) {
      out.push({
        id: `${month}:warn:${b.categoryId}`,
        tone: 'warning',
        title: `${b.name} chegou em ${Math.round((b.spentCents / b.limitCents) * 100)}% do limite`,
        detail: `Ainda cabem ${formatBRL(b.limitCents - b.spentCents)} até o fim do mês.`,
      });
    }
  }
  if (input.livreCents < 0) {
    out.push({
      id: `${month}:livre-negativo`,
      tone: 'danger',
      title: 'O mês não fecha',
      detail: `O que já tem destino passa do seu dinheiro em ${formatBRL(-input.livreCents)}. Reveja contas anuais, objetivos ou o dia a dia.`,
      action: { kind: 'transactions', label: 'Ver extrato' },
    });
  }
  for (const g of input.goals) {
    const missing = (g.monthly_plan_cents ?? 0) - g.contributed_this_month_cents;
    if (g.monthly_plan_cents && missing > 0) {
      out.push({ id: `${month}:goal:${g.id}`, tone: 'info', title: `Guardar ${formatBRL(missing)} para ${g.name}`, detail: 'É o seu compromisso do mês com essa meta.', action: { kind: 'goals', label: 'Registrar aporte' } });
    }
  }
  if (input.recurring.length) {
    const total = input.recurring.reduce((s, r) => s + r.yearlyCents, 0);
    const n = input.recurring.length;
    out.push({
      id: `${month}:recorrentes:${input.recurring.map((r) => r.key).join('|')}`,
      tone: 'info',
      title: `Achei ${n} gasto${n === 1 ? '' : 's'} que se repete${n === 1 ? '' : 'm'} todo mês`,
      detail: `${input.recurring.slice(0, 3).map((r) => r.description).join(', ')}${n > 3 ? '…' : ''}. Juntos, dão ${formatBRL(total)} por ano.`,
      action: { kind: 'recurring', label: 'Ver e transformar em recorrência' },
    });
  }
  const onTrack = input.budgets.filter((b) => b.level === 'ok' && b.spentCents > 0);
  for (const b of onTrack.slice(0, 2)) out.push({ id: `${month}:ok:${b.categoryId}`, tone: 'good', title: `${b.name} dentro do ritmo`, detail: `${formatBRL(b.spentCents)} de ${formatBRL(b.limitCents)}.` });
  const order = { danger: 0, warning: 1, info: 2, good: 3 };
  return out.sort((a, b) => order[a.tone] - order[b.tone]);
}

export type BuyVerdict = { verdict: 'ok' | 'tight' | 'no'; label: string; reason: string };

/**
 * "Posso comprar?": olha o Livre do mês e, se informada, a categoria. Regras simples e explicadas:
 * passa do Livre → não; estoura a categoria ou leva mais da metade do Livre → cabe com custo; senão → pode ir.
 */
export function canIBuy(p: { priceCents: number; livreCents: number; daysLeft: number; category?: { name: string; remainingCents: number } | null }): BuyVerdict {
  const after = p.livreCents - p.priceCents;
  if (p.priceCents > p.livreCents) {
    return { verdict: 'no', label: 'Não recomendo agora', reason: p.livreCents <= 0 ? 'O mês já não tem sobra livre.' : `Passa do que sobra no mês em ${formatBRL(-after)}.` };
  }
  if (p.category && p.priceCents > p.category.remainingCents) {
    const over = p.priceCents - Math.max(0, p.category.remainingCents);
    return { verdict: 'tight', label: 'Cabe com custo', reason: `Cabe no Livre, mas ${p.category.name} passa do limite em ${formatBRL(over)}.` };
  }
  if (p.priceCents > p.livreCents * 0.5) {
    const perDay = p.daysLeft > 0 ? Math.floor(after / (p.daysLeft + 1)) : after;
    return { verdict: 'tight', label: 'Cabe com custo', reason: `Leva ${Math.round((p.priceCents / p.livreCents) * 100)}% do que sobra. Depois, ficam ${formatBRL(after)} (≈ ${formatBRL(perDay)} por dia).` };
  }
  return { verdict: 'ok', label: 'Pode ir', reason: `Depois da compra, ainda sobram ${formatBRL(after)} no mês.` };
}

/** Reserva de emergência: média de gastos dos últimos meses completos × meses de cobertura. */
export function emergencyReserve(monthlyExpenseCents: number[], savedCents: number, months = 6) {
  const used = monthlyExpenseCents.filter((v) => v > 0);
  if (!used.length) return null;
  const avg = Math.round(used.reduce((s, v) => s + v, 0) / used.length);
  const target = avg * months;
  return { avgMonthlyCents: avg, targetCents: target, savedCents, missingCents: Math.max(0, target - savedCents), ratio: target ? Math.min(1, savedCents / target) : 0, basedOnMonths: used.length };
}
