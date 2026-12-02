import { formatBRL } from '@vyron/core';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, CreditCard, Trash2 } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/ui/components';
import { colors, space } from '@/ui/tokens';

import type { Transaction } from './api';

const ICON = { expense: ArrowUpRight, income: ArrowDownLeft, transfer: ArrowLeftRight, card_payment: CreditCard } as const;

export function TransactionRow({ tx, categoryName, onDelete }: { tx: Transaction; categoryName?: string; onDelete?: () => void }) {
  const Icon = ICON[tx.type];
  const sign = tx.type === 'income' ? '+ ' : tx.type === 'expense' ? '− ' : '';
  const meta = [
    `${tx.date.slice(8, 10)}/${tx.date.slice(5, 7)}`,
    categoryName,
    tx.card_id && tx.type === 'expense' ? `fatura ${tx.statement_key?.slice(5)}/${tx.statement_key?.slice(2, 4)}` : null,
    tx.tags.length ? tx.tags.map((t) => `#${t}`).join(' ') : null,
  ].filter(Boolean);
  return (
    <View style={styles.row}>
      <Icon color={tx.type === 'income' ? colors.success : colors.petrolLight} size={18} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={1}>{tx.description}</Text>
        <Text variant="caption" tone="faint" numberOfLines={1}>
          {meta.join(' · ')}
        </Text>
      </View>
      <Text tone={tx.type === 'income' ? 'success' : 'default'}>
        {sign}
        {formatBRL(tx.amount_cents)}
      </Text>
      {onDelete ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Excluir ${tx.description}`} onPress={onDelete} hitSlop={10}>
          <Trash2 color={colors.textFaint} size={16} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 4 },
});
