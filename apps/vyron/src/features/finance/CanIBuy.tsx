import { addDays, canIBuy, civilToIso, daysInMonth, formatBRL, parseBRL, today as todayIn } from '@vyron/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useCreateTask } from '@/features/planner/api';
import { syncReminder } from '@/features/planner/reminders';
import { useProfile } from '@/features/profile/useProfile';
import { Button, Chip, SkeletonCard, Text, TextField, useToast } from '@/ui/components';
import { colors, radius, space } from '@/ui/tokens';

import { useMonthOverview } from './useMonthOverview';

const OPTIONS = [
  { key: 'ok', label: 'Pode ir' },
  { key: 'tight', label: 'Cabe com custo' },
  { key: 'no', label: 'Não recomendo agora' },
] as const;

/**
 * "Posso comprar?": olha o Livre do mês (e a categoria, se escolhida) e responde com o motivo.
 * "Decidir amanhã" cria uma tarefa com lembrete para amanhã às 9h — o Vyron pergunta de novo.
 */
export function CanIBuyPanel({ initialItem = '', initialPriceCents = null }: { initialItem?: string; initialPriceCents?: number | null }) {
  const tz = useProfile().data?.timezone ?? 'America/Sao_Paulo';
  const month = useMonthOverview();
  const createTask = useCreateTask();
  const toast = useToast();
  const [item, setItem] = useState(initialItem);
  const [price, setPrice] = useState(initialPriceCents ? formatBRL(initialPriceCents).replace(/^R\$\s?/, '') : '');
  const [cat, setCat] = useState<string | null>(null);
  const [decided, setDecided] = useState<string | null>(null);

  if (month.loading) return <SkeletonCard lines={3} />;
  if (month.error || !month.data) return <Text tone="danger">Não consegui olhar suas finanças agora.</Text>;
  const cents = parseBRL(price);
  const today = month.today;
  const daysLeft = daysInMonth(today.year, today.month) - today.day;
  const names = new Map(month.queries.categories.data!.map((c) => [c.id, c.name]));
  const budgets = month.data.ov.budgets;
  const chosen = budgets.find((b) => b.categoryId === cat);
  const result = cents ? canIBuy({ priceCents: cents, livreCents: month.data.allocation.livreCents, daysLeft, category: chosen ? { name: names.get(chosen.categoryId) ?? 'Categoria', remainingCents: chosen.remainingCents } : null }) : null;
  const label = item.trim() || 'compra';

  async function decideTomorrow() {
    if (!cents) return;
    const tomorrow = civilToIso(addDays(todayIn(tz), 1));
    try {
      const id = await createTask.mutateAsync({ title: `Decidir: ${label} (${formatBRL(cents)})`, notes: `Ontem você pensou em comprar: ${label}. Um dia depois, ainda quer?${result ? `\n\n${result.label}: ${result.reason}` : ''}`, due_date: tomorrow, due_time: '09:00', priority: 0 });
      await syncReminder({ kind: 'task', id }, 0, { due_date: tomorrow, due_time: '09:00', timezone: tz });
      setDecided('tomorrow');
      toast.success('Amanhã às 9h eu te pergunto de novo');
    } catch {
      toast.error('Não consegui agendar. Tente de novo.');
    }
  }

  return (
    <View style={{ gap: space.md }}>
      <TextField label="O que você quer comprar?" value={item} onChangeText={setItem} maxLength={80} placeholder="Ex.: tênis, fone, jantar" />
      <TextField label="Preço (R$)" value={price} onChangeText={setPrice} keyboardType="decimal-pad" placeholder="380,00" />
      {budgets.length ? (
        <>
          <Text variant="caption" tone="muted">
            De qual categoria sai? (opcional)
          </Text>
          <View style={styles.chips}>
            {budgets.map((b) => (
              <Chip key={b.categoryId} label={names.get(b.categoryId) ?? 'Categoria'} selected={cat === b.categoryId} onPress={() => setCat(cat === b.categoryId ? null : b.categoryId)} />
            ))}
          </View>
        </>
      ) : null}

      {result ? (
        <View style={styles.result}>
          <View style={styles.segment}>
            {OPTIONS.map((o) => (
              <View key={o.key} style={[styles.option, result.verdict === o.key && styles[`on_${o.key}`]]}>
                <Text variant="caption" tone={result.verdict === o.key ? 'default' : 'faint'} style={{ textAlign: 'center' }}>
                  {o.label}
                </Text>
              </View>
            ))}
          </View>
          <Text>{result.reason}</Text>
          <Text variant="caption" tone="faint">
            Livre no mês: {formatBRL(month.data.allocation.livreCents)}. É uma conta sobre os seus números, não uma recomendação financeira.
          </Text>
          {decided ? (
            <Text tone="accent">{decided === 'tomorrow' ? 'Combinado: amanhã eu pergunto de novo.' : `Boa. ${formatBRL(cents!)} continuam livres.`}</Text>
          ) : (
            <View style={styles.chips}>
              <Button label="Decidir amanhã" compact variant="secondary" loading={createTask.isPending} onPress={() => void decideTomorrow()} />
              <Button label="Desisti" compact variant="ghost" onPress={() => (setDecided('no'), toast.success(`${formatBRL(cents!)} continuam livres`))} />
              <Button label="Vou comprar" compact onPress={() => router.push('/lancamento')} />
            </View>
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  result: { gap: space.md, padding: space.md, borderRadius: radius.lg, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.border },
  segment: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: radius.md, backgroundColor: colors.surface1 },
  option: { flex: 1, minHeight: 44, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  on_ok: { backgroundColor: 'rgba(61,214,140,0.18)', borderWidth: 1, borderColor: colors.success },
  on_tight: { backgroundColor: 'rgba(245,184,75,0.16)', borderWidth: 1, borderColor: colors.warning },
  on_no: { backgroundColor: 'rgba(242,107,107,0.16)', borderWidth: 1, borderColor: colors.danger },
});
