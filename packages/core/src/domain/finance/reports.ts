import { addDays, type CivilDate, civilToIso, daysInMonth } from '../planner/time.ts';
import { dailyPace } from './budget.ts';
import { type CardCycle, statementByKey } from './cards.ts';
import { isVariableExpense, type OverviewRule, type OverviewTx } from './overview.ts';
import { pendingRecurrenceDates } from './recurrence.ts';

export type ReportTx = OverviewTx & { account_id: string | null; to_account_id: string | null; card_id: string | null };

const ym = (iso: string) => iso.slice(0, 7);

/** Últimos N meses (AAAA-MM), do mais antigo ao atual. */
export function lastMonths(today: CivilDate, n: number): string[] {
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const m0 = today.month - 1 - i;
    const y = today.year + Math.floor(m0 / 12);
    const m = (((m0 % 12) + 12) % 12) + 1;
    out.push(`${y}-${String(m).padStart(2, '0')}`);
  }
  return out;
}

/** Receitas × despesas por mês (transferências e pagamentos de fatura não contam; compra no cartão conta na data da compra). */
export function incomeVsExpense(txs: ReportTx[], months: string[]) {
  return months.map((month) => {
    const inMonth = txs.filter((t) => ym(t.date) === month);
    const income = inMonth.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount_cents, 0);
    const expense = inMonth.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount_cents, 0);
    return { month, income, expense, net: income - expense };
  });
}

/** Gasto do mês por categoria principal (subcategorias somadas na principal), do maior para o menor. */
export function spendingByCategory(txs: ReportTx[], categories: { id: string; parent_id: string | null }[], month: string) {
  const parentOf = new Map(categories.map((c) => [c.id, c.parent_id]));
  const totals = new Map<string | null, number>();
  for (const t of txs) {
    if (t.type !== 'expense' || ym(t.date) !== month) continue;
    const cat = t.category_id ? (parentOf.get(t.category_id) ?? t.category_id) : null;
    totals.set(cat, (totals.get(cat) ?? 0) + t.amount_cents);
  }
  const total = [...totals.values()].reduce((s, v) => s + v, 0);
  return [...totals]
    .map(([categoryId, cents]) => ({ categoryId, cents, share: total ? cents / total : 0 }))
    .sort((a, b) => b.cents - a.cents);
}

/**
 * Patrimônio no fim de cada mês: saldo das contas (inicial + movimentos até a data) − dívida no cartão
 * (compras − pagamentos até a data). O saldo inicial é tratado como já existente no começo da série.
 */
export function netWorthByMonth(txs: ReportTx[], openingTotalCents: number, months: string[]) {
  return months.map((month) => {
    const [y, m] = month.split('-').map(Number) as [number, number];
    const end = `${month}-${String(daysInMonth(y, m)).padStart(2, '0')}`;
    let accounts = openingTotalCents;
    let cardDebt = 0;
    for (const t of txs) {
      if (t.date > end) continue;
      if (t.type === 'income') accounts += t.amount_cents;
      else if (t.type === 'expense') {
        if (t.card_id) cardDebt += t.amount_cents;
        else accounts -= t.amount_cents;
      } else if (t.type === 'card_payment') {
        accounts -= t.amount_cents;
        cardDebt -= t.amount_cents;
      } // transferência: neutra no total
    }
    return { month, cents: accounts - cardDebt };
  });
}

export type ForecastInput = {
  today: CivilDate;
  startBalanceCents: number; // contas que entram no disponível (sem poupança)
  openBills: { kind: 'payable' | 'receivable'; amount_cents: number; due_date: string }[];
  recurring: OverviewRule[];
  cards: (CardCycle & { id: string })[];
  statements: { card_id: string; statement_key: string; open_cents: number }[];
  /** Lançamentos dos últimos ~60 dias, para o ritmo de gasto avulso. */
  recentTx: OverviewTx[];
  days?: number;
};

/**
 * Saldo previsto dia a dia: contas a pagar/receber, recorrências de conta, vencimento das faturas em aberto
 * e o gasto avulso médio dos últimos 30 dias. Contas vencidas entram no primeiro dia.
 */
export function forecastBalance(input: ForecastInput) {
  const days = input.days ?? 30;
  const todayIso = civilToIso(input.today);
  const from30 = civilToIso(addDays(input.today, -30));
  const variable30 = input.recentTx.filter((t) => t.date > from30 && t.date <= todayIso && isVariableExpense(t)).reduce((s, t) => s + t.amount_cents, 0);
  const pace = dailyPace(variable30, 30);
  const endDay = addDays(input.today, days);

  const delta = new Map<string, number>();
  const add = (date: string, cents: number) => {
    const d = date < todayIso ? todayIso : date;
    delta.set(d, (delta.get(d) ?? 0) + cents);
  };
  for (const b of input.openBills) add(b.due_date, b.kind === 'payable' ? -b.amount_cents : b.amount_cents);
  for (const r of input.recurring) {
    if (!r.active || !r.account_id) continue;
    for (const d of pendingRecurrenceDates(r, endDay)) add(civilToIso(d), r.type === 'income' ? r.amount_cents : -r.amount_cents);
  }
  for (const c of input.cards) {
    for (const s of input.statements) {
      if (s.card_id !== c.id || s.open_cents <= 0) continue;
      add(civilToIso(statementByKey(c, s.statement_key).due), -s.open_cents);
    }
  }

  const points: { date: string; cents: number }[] = [];
  let balance = input.startBalanceCents;
  let min: { date: string; cents: number } | null = null;
  for (let i = 0; i <= days; i++) {
    const d = civilToIso(addDays(input.today, i));
    balance += delta.get(d) ?? 0;
    if (i > 0) balance -= Math.round(pace);
    points.push({ date: d, cents: balance });
    if (!min || balance < min.cents) min = { date: d, cents: balance };
  }
  return { points, min: min!, paceCents: Math.round(pace), endCents: balance };
}
