import { formatBRL } from '../money/money.ts';
import { addDays, type CivilDate, civilToIso, daysInMonth } from '../planner/time.ts';
import type { CardCycle } from './cards.ts';

export type AlertBill = { kind: 'payable' | 'receivable'; description: string; amount_cents: number; due_date: string; remind_days_before: number | null };
export type AlertCard = CardCycle & { name: string; openByKey: Record<string, number> };

const when = (dueIso: string, todayIso: string, tomorrowIso: string) =>
  dueIso === todayIso ? 'hoje' : dueIso === tomorrowIso ? 'amanhã' : `dia ${dueIso.slice(8, 10)}/${dueIso.slice(5, 7)}`;

/**
 * Avisos do dia (uma vez por dia). Conta com lembrete: avisa N dias antes e no dia; vencida: avisa no dia seguinte.
 * Cartão: avisa 3 dias antes e no dia do vencimento, se a fatura tiver valor em aberto.
 */
export function financeAlerts(today: CivilDate, bills: AlertBill[], cards: AlertCard[]): string[] {
  const t = civilToIso(today);
  const tomorrow = civilToIso(addDays(today, 1));
  const yesterday = civilToIso(addDays(today, -1));
  const out: string[] = [];
  for (const b of bills) {
    const verb = b.kind === 'payable' ? 'Pagar' : 'Receber';
    if (b.due_date === yesterday) out.push(`${b.description} (${formatBRL(b.amount_cents)}) venceu ontem e não foi marcada como ${b.kind === 'payable' ? 'paga' : 'recebida'}`);
    else if (b.remind_days_before !== null) {
      const remindOn = civilToIso(addDays(today, b.remind_days_before));
      if (b.due_date === remindOn || (b.remind_days_before > 0 && b.due_date === t)) out.push(`${verb} ${b.description} ${when(b.due_date, t, tomorrow)}: ${formatBRL(b.amount_cents)}`);
    }
  }
  for (const c of cards) {
    // A chave da fatura é o AAAA-MM do vencimento: basta ver se hoje ou daqui a 3 dias é dia de vencimento.
    for (const offset of [0, 3]) {
      const day = addDays(today, offset);
      const key = `${day.year}-${String(day.month).padStart(2, '0')}`;
      const open = c.openByKey[key] ?? 0;
      if (open > 0 && Math.min(c.dueDay, daysInMonth(day.year, day.month)) === day.day) {
        out.push(`Fatura ${c.name} vence ${when(civilToIso(day), t, tomorrow)}: ${formatBRL(open)}`);
      }
    }
  }
  return [...new Set(out)];
}
