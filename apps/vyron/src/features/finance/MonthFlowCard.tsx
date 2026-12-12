import { formatBRL, incomeVsExpense, spendingByCategory } from '@vyron/core';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card, ProgressBar, Text } from '@/ui/components';
import { colors, radius, space } from '@/ui/tokens';

import type { Category, Transaction } from './api';
import { categoryStyle } from './categoryStyle';

/** "Para onde foi o meu dinheiro?": entrou, saiu, sobrou e as categorias do mês (até hoje). */
export function MonthFlowCard({ transactions, categories, month, monthLabel }: { transactions: Transaction[]; categories: Category[]; month: string; monthLabel: string }) {
  const [flow] = incomeVsExpense(transactions, [month]);
  const byCat = spendingByCategory(transactions, categories, month).slice(0, 5);
  const name = new Map(categories.map((c) => [c.id, c.name]));
  if (!flow || (!flow.income && !flow.expense)) return null;
  const max = Math.max(...byCat.map((c) => c.cents), 1);
  return (
    <Card
      title={`${monthLabel} por categoria`}
      right={
        <Pressable accessibilityRole="button" onPress={() => router.push('/relatorios')} hitSlop={8}>
          <Text variant="label" tone="accent">
            Relatórios
          </Text>
        </Pressable>
      }
    >
      <View style={styles.flow}>
        <View style={styles.flowRow}>
          <Text variant="caption" tone="muted">
            Entrou
          </Text>
          <Text variant="label" tone="success">
            {formatBRL(flow.income)}
          </Text>
        </View>
        <View style={styles.flowRow}>
          <Text variant="caption" tone="muted">
            Saiu
          </Text>
          <Text variant="label">{formatBRL(flow.expense)}</Text>
        </View>
        <View style={[styles.flowRow, styles.flowTotal]}>
          <Text variant="label">Sobrou no mês</Text>
          <Text variant="heading" tone={flow.net < 0 ? 'danger' : 'accent'}>
            {formatBRL(flow.net)}
          </Text>
        </View>
      </View>
      {byCat.map((c) => {
        const label = c.categoryId ? (name.get(c.categoryId) ?? 'Categoria') : 'Sem categoria';
        const st = categoryStyle(c.categoryId ? name.get(c.categoryId) : null);
        return (
          <View key={c.categoryId ?? 'none'} style={styles.cat}>
            <View style={[styles.icon, { backgroundColor: `${st.color}22` }]}>
              <st.icon color={st.color} size={16} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <View style={styles.between}>
                <Text variant="label" numberOfLines={1} style={{ flex: 1 }}>
                  {label}
                </Text>
                <Text variant="label" style={{ flexShrink: 0 }}>
                  {formatBRL(c.cents)}
                </Text>
              </View>
              <ProgressBar value={c.cents / max} color={st.color} height={4} />
            </View>
          </View>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  flow: { backgroundColor: colors.surface2, borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: space.sm, gap: 4 },
  flowRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  flowTotal: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 6, marginTop: 2 },
  cat: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  icon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  between: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
