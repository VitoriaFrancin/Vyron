import { addDays, civilToIso, daysInMonth, emergencyReserve, formatBRL, incomeVsExpense, lastMonths, today as todayIn } from '@vyron/core';
import { ShieldCheck } from 'lucide-react-native';
import { View } from 'react-native';

import { useProfile } from '@/features/profile/useProfile';
import { Card, ProgressBar, Text } from '@/ui/components';
import { colors, space } from '@/ui/tokens';

import { useAccounts, useBalances, useTransactions } from './api';

/** Reserva de emergência calculada com os gastos reais dos últimos 3 meses completos × 6; guardado = contas Poupança. */
export function ReserveCard() {
  const tz = useProfile().data?.timezone ?? 'America/Sao_Paulo';
  const today = todayIn(tz);
  const firstOfMonth = { ...today, day: 1 };
  const lastFull = addDays(firstOfMonth, -1); // último dia do mês passado
  const months = lastMonths(lastFull, 3);
  const from = `${months[0]}-01`;
  const to = civilToIso({ ...lastFull, day: daysInMonth(lastFull.year, lastFull.month) });
  const tx = useTransactions(from, to);
  const accounts = useAccounts();
  const balances = useBalances();
  if (!tx.data || !accounts.data || !balances.data) return null;
  const savings = new Set(accounts.data.filter((a) => a.kind === 'savings').map((a) => a.id));
  const saved = balances.data.filter((b) => savings.has(b.account_id)).reduce((s, b) => s + Math.max(0, b.balance_cents), 0);
  const r = emergencyReserve(incomeVsExpense(tx.data, months).map((m) => m.expense), saved);
  if (!r) {
    return (
      <Card title="Reserva de emergência">
        <Text tone="muted">Com um mês completo de lançamentos, o Vyron calcula a sua reserva pelos seus gastos de verdade.</Text>
      </Card>
    );
  }
  return (
    <Card title="Reserva de emergência">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <ShieldCheck color={colors.petrolLight} size={20} />
        <Text variant="title">{formatBRL(r.targetCents)}</Text>
      </View>
      <Text variant="caption" tone="muted">
        6 meses dos seus gastos (média de {formatBRL(r.avgMonthlyCents)} por mês, {r.basedOnMonths === 1 ? 'último mês' : `últimos ${r.basedOnMonths} meses`})
      </Text>
      <ProgressBar value={r.ratio} color={colors.success} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text variant="caption" tone="muted">
          {formatBRL(r.savedCents)} guardados
        </Text>
        <Text variant="caption">{r.missingCents ? `faltam ${formatBRL(r.missingCents)}` : 'completa'}</Text>
      </View>
      <Text variant="caption" tone="faint">
        Guardado = saldo das contas do tipo Poupança.
      </Text>
    </Card>
  );
}
