import { formatBRL } from '@vyron/core';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, CreditCard, Trash2 } from 'lucide-react-native';
import { Pressable } from 'react-native';

import { ListRow } from '@/ui/components';
import { colors } from '@/ui/tokens';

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
    <ListRow
      icon={Icon}
      iconColor={tx.type === 'income' ? colors.success : colors.petrolLight}
      title={tx.description}
      subtitle={meta.join(' · ')}
      value={`${sign}${formatBRL(tx.amount_cents)}`}
      valueTone={tx.type === 'income' ? 'success' : 'default'}
      right={
        onDelete ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Excluir ${tx.description}`} onPress={onDelete} hitSlop={10}>
            <Trash2 color={colors.textFaint} size={16} />
          </Pressable>
        ) : undefined
      }
    />
  );
}


