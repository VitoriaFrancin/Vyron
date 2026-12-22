import { civilFromIso, civilToIso, daysInMonth, type Insight, type RecurringCandidate, formatBRL } from '@vyron/core';
import { router } from 'expo-router';
import { CircleAlert, CircleCheck, Info, Repeat, TriangleAlert, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, ListRow, Sheet, Text, useToast } from '@/ui/components';
import { colors, radius, space } from '@/ui/tokens';

import { type Transaction, useSaveRecurring } from './api';
import { useDismissed } from './useDismissed';

const TONE = {
  danger: { icon: CircleAlert, color: colors.danger },
  warning: { icon: TriangleAlert, color: colors.warning },
  info: { icon: Info, color: colors.petrolLight },
  good: { icon: CircleCheck, color: colors.success },
} as const;

/** "Precisa da sua atenção": o que fazer agora, com ação direta e "foi pontual" para dispensar no mês. */
export function InsightsCard({ insights, recurring, transactions, onIgnoreRecurring }: {
  insights: Insight[];
  recurring: RecurringCandidate[];
  transactions: Transaction[];
  onIgnoreRecurring: (key: string) => void;
}) {
  const dismissed = useDismissed('vyron.insights.dismissed');
  const [showRecurring, setShowRecurring] = useState(false);
  const visible = insights.filter((i) => !dismissed.ids.includes(i.id));
  if (!visible.length) return null;
  const attention = visible.filter((i) => i.tone !== 'good');
  const good = visible.filter((i) => i.tone === 'good');

  function act(i: Insight) {
    if (!i.action) return;
    if (i.action.kind === 'recurring') setShowRecurring(true);
    else router.push(i.action.kind === 'budgets' ? '/orcamentos' : i.action.kind === 'goals' ? '/metas' : '/lancamentos');
  }

  return (
    <View style={styles.wrap}>
      {attention.length ? (
        <Text variant="overline" tone="muted">
          Precisa da sua atenção
        </Text>
      ) : null}
      {attention.map((i) => {
        const t = TONE[i.tone];
        return (
          <View key={i.id} style={[styles.item, { borderLeftColor: t.color }]}>
            <View style={styles.head}>
              <t.icon color={t.color} size={18} />
              <Text variant="label" style={{ flex: 1 }}>
                {i.title}
              </Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Dispensar este aviso" onPress={() => dismissed.dismiss(i.id)} hitSlop={10}>
                <X color={colors.textFaint} size={16} />
              </Pressable>
            </View>
            <Text variant="caption" tone="muted">
              {i.detail}
            </Text>
            <View style={styles.actions}>
              {i.action ? <Button label={i.action.label} compact variant="secondary" onPress={() => act(i)} /> : null}
              {i.tone === 'danger' || i.tone === 'warning' ? <Button label="Foi pontual" compact variant="ghost" onPress={() => dismissed.dismiss(i.id)} /> : null}
            </View>
          </View>
        );
      })}
      {good.length ? (
        <>
          <Text variant="overline" tone="muted">
            Você está indo bem
          </Text>
          {good.map((i) => (
            <View key={i.id} style={styles.good}>
              <CircleCheck color={colors.success} size={16} />
              <Text variant="label" style={{ flex: 1 }}>
                {i.title}
              </Text>
              <Text variant="caption" tone="faint">
                {i.detail}
              </Text>
            </View>
          ))}
        </>
      ) : null}
      <RecurringSheet visible={showRecurring} onClose={() => setShowRecurring(false)} candidates={recurring} transactions={transactions} onIgnore={onIgnoreRecurring} />
    </View>
  );
}

function RecurringSheet({ visible, onClose, candidates, transactions, onIgnore }: {
  visible: boolean;
  onClose: () => void;
  candidates: RecurringCandidate[];
  transactions: Transaction[];
  onIgnore: (key: string) => void;
}) {
  const save = useSaveRecurring();
  const toast = useToast();
  function create(c: RecurringCandidate) {
    const last = transactions.find((t) => t.description === c.description && t.date === c.lastDate);
    if (!last) return;
    const last0 = civilFromIso(c.lastDate);
    const day = last0.day;
    // começa no mês seguinte ao último lançamento, para não duplicar o que já foi lançado
    const ny = last0.month === 12 ? last0.year + 1 : last0.year;
    const nm = last0.month === 12 ? 1 : last0.month + 1;
    const start = civilToIso({ year: ny, month: nm, day: Math.min(day, daysInMonth(ny, nm)) });
    save.mutate(
      {
        id: null,
        input: {
          type: 'expense',
          description: c.description,
          amount_cents: c.avgCents,
          day_of_month: day,
          account_id: last.card_id ? null : last.account_id,
          card_id: last.card_id,
          category_id: last.category_id,
          start_date: start,
          end_date: null,
          subscription: false,
        },
      },
      { onSuccess: () => (toast.success(`${c.description} virou recorrência`), onIgnore(c.key)) },
    );
  }
  return (
    <Sheet visible={visible} title="Gastos que se repetem" onClose={onClose}>
      <Text variant="caption" tone="muted">
        Viram recorrência: o Vyron lança sozinho todo mês e já conta no Livre. O lançamento deste mês já feito não se repete.
      </Text>
      {candidates.length === 0 ? <Text tone="muted">Nada pendente.</Text> : null}
      {candidates.map((c) => (
        <View key={c.key} style={{ gap: space.xs }}>
          <ListRow icon={Repeat} title={c.description} subtitle={`${c.months} meses · ${formatBRL(c.yearlyCents)} por ano`} value={formatBRL(c.avgCents)} />
          <View style={styles.actions}>
            <Button label="Criar recorrência" compact loading={save.isPending} onPress={() => create(c)} />
            <Button label="Não é recorrente" compact variant="ghost" onPress={() => onIgnore(c.key)} />
          </View>
        </View>
      ))}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  item: { backgroundColor: colors.surface1, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, borderLeftWidth: 3, padding: space.md, gap: space.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  good: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.sm },
});
