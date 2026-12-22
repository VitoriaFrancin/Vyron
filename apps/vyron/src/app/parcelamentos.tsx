import { formatBRL, installmentProgress, today as todayIn } from '@vyron/core';
import { router } from 'expo-router';
import { Check } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useCards, useInstallmentPlans, useStatements } from '@/features/finance/api';
import { useProfile } from '@/features/profile/useProfile';
import { BigNumber, Card, ProgressBar, Screen, SkeletonCard, Text } from '@/ui/components';
import { colors, radius, space } from '@/ui/tokens';

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const monthLabel = (key: string, withYear = false) => {
  const [y, m] = key.split('-');
  return `${MONTHS[Number(m) - 1]}${withYear ? `/${y}` : ''}`;
};

/** Parcelamentos no cartão: em qual parcela está, quanto falta e quando acaba (inspirado no Contavo). */
export default function ParcelamentosScreen() {
  const tz = useProfile().data?.timezone ?? 'America/Sao_Paulo';
  const today = todayIn(tz);
  const plans = useInstallmentPlans();
  const cards = useCards();
  const statements = useStatements();

  if (plans.isPending || cards.isPending || statements.isPending) {
    return (
      <Screen title="Parcelamentos">
        <SkeletonCard />
      </Screen>
    );
  }
  if (plans.isError || cards.isError || statements.isError) {
    return (
      <Screen title="Parcelamentos">
        <Text tone="danger">Não foi possível carregar os parcelamentos.</Text>
      </Screen>
    );
  }

  const cardById = new Map(cards.data.map((c) => [c.id, c]));
  const paidKeys = (cardId: string) =>
    new Set(statements.data.filter((s) => s.card_id === cardId && s.purchases_cents > 0 && s.open_cents <= 0).map((s) => s.statement_key));
  const rows = plans.data
    .map((p) => {
      const card = cardById.get(p.card_id);
      if (!card) return null;
      return { plan: p, card, prog: installmentProgress(p, p.financial_transactions, { closingDay: card.closing_day, dueDay: card.due_day }, today, paidKeys(card.id)) };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null);
  const active = rows.filter((r) => !r.prog.done);
  const finished = rows.filter((r) => r.prog.done);
  const remaining = active.reduce((s, r) => s + r.prog.remainingCents, 0);
  const thisMonth = active.reduce((s, r) => s + (r.prog.current?.cents ?? 0), 0);

  return (
    <Screen title="Parcelamentos">
      <Card>
        <Text variant="caption" tone="muted">
          Ainda a pagar · {active.length} {active.length === 1 ? 'compra' : 'compras'}
        </Text>
        <BigNumber main={formatBRL(remaining)} size="title" />
        {thisMonth ? (
          <Text variant="caption" tone="muted">
            {formatBRL(thisMonth)} nas próximas faturas
          </Text>
        ) : null}
      </Card>

      {rows.length === 0 ? (
        <Card>
          <Text tone="muted">Nenhuma compra parcelada. Ao lançar uma compra no cartão, escolha o número de parcelas e ela aparece aqui.</Text>
        </Card>
      ) : null}

      {active.map(({ plan, card, prog }) => (
        <Pressable key={plan.id} accessibilityRole="button" onPress={() => router.push(`/cartao/${card.id}`)}>
          <Card>
            <View style={styles.head}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text numberOfLines={2}>{plan.description}</Text>
                <Text variant="caption" tone="faint" numberOfLines={1}>
                  {formatBRL(plan.total_cents)} em {plan.installments}× · {card.name}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text variant="label">{formatBRL(prog.perInstallmentCents)}</Text>
                <Text variant="caption" tone="faint">
                  por parcela
                </Text>
              </View>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.months}>
              {prog.months.map((m) => (
                <View key={m.key} style={styles.month} accessibilityLabel={`Parcela ${m.no}, fatura de ${monthLabel(m.key, true)}: ${m.state === 'paid' ? 'paga' : m.state === 'current' ? 'em aberto' : 'a vencer'}`}>
                  <View style={[styles.dot, m.state === 'paid' && styles.dotPaid, m.state === 'current' && styles.dotCurrent]}>
                    {m.state === 'paid' ? <Check color={colors.onPrimary} size={12} strokeWidth={3} /> : <Text style={styles.dotText}>{m.no}</Text>}
                  </View>
                  <Text variant="caption" tone={m.state === 'current' ? 'default' : 'faint'} style={{ fontSize: 11 }}>
                    {monthLabel(m.key)}
                  </Text>
                </View>
              ))}
            </ScrollView>

            <ProgressBar value={prog.paid / prog.total} />
            <View style={styles.stats}>
              <View style={styles.stat}>
                <Text variant="caption" tone="faint">
                  {prog.paid} de {prog.total} pagas · termina em
                </Text>
                <Text variant="label">{prog.endKey ? monthLabel(prog.endKey, true) : '—'}</Text>
              </View>
              <View style={[styles.stat, { alignItems: 'flex-end' }]}>
                <Text variant="caption" tone="faint">
                  Ainda falta
                </Text>
                <Text variant="label" numberOfLines={1}>
                  {formatBRL(prog.remainingCents)}
                </Text>
              </View>
            </View>
          </Card>
        </Pressable>
      ))}

      {finished.length > 0 ? (
        <Card title="Quitadas">
          {finished.map(({ plan, card }) => (
            <View key={plan.id} style={styles.head}>
              <Check color={colors.success} size={16} />
              <Text style={{ flex: 1 }} numberOfLines={1}>
                {plan.description}
              </Text>
              <Text variant="caption" tone="faint" numberOfLines={1}>
                {formatBRL(plan.total_cents)} · {card.name.split('·').pop()?.trim()}
              </Text>
            </View>
          ))}
        </Card>
      ) : null}

      <Text variant="caption" tone="faint">
        Uma parcela conta como paga quando a fatura dela já venceu ou foi paga no Vyron.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  months: { gap: space.sm, paddingVertical: space.xs },
  month: { alignItems: 'center', gap: 4, minWidth: 34 },
  dot: { width: 28, height: 28, borderRadius: radius.pill, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  dotPaid: { backgroundColor: colors.success, borderColor: colors.success },
  dotCurrent: { borderColor: colors.accent, backgroundColor: colors.petrolDeep },
  dotText: { fontSize: 11, lineHeight: 14, color: colors.textMuted },
  stats: { flexDirection: 'row', justifyContent: 'space-between', gap: space.sm },
  stat: { flexShrink: 1, gap: 2 },
});
