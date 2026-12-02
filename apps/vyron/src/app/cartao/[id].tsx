import { civilToIso, formatBRL, parseBRL, statementByKey, statementFor, today as todayIn } from '@vyron/core';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Check } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useAccounts, useCards, useCategories, useDeleteTransaction, usePayStatement, useStatements, useTransactions } from '@/features/finance/api';
import { TransactionRow } from '@/features/finance/TransactionRow';
import { useProfile } from '@/features/profile/useProfile';
import { confirmAction } from '@/lib/confirm';
import { BigNumber, Button, Card, Chip, Screen, splitMoney, Text, TextField } from '@/ui/components';
import { colors, space } from '@/ui/tokens';

const fmtDay = (d: { day: number; month: number }) => `${String(d.day).padStart(2, '0')}/${String(d.month).padStart(2, '0')}`;

export default function CartaoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const tz = useProfile().data?.timezone ?? 'America/Sao_Paulo';
  const today = todayIn(tz);
  const cards = useCards();
  const statements = useStatements();
  const accounts = useAccounts();
  const categories = useCategories();
  const card = cards.data?.find((c) => c.id === id) ?? null;
  const cycle = card ? { closingDay: card.closing_day, dueDay: card.due_day } : null;
  const currentKey = cycle ? statementFor(cycle, today).key : null;
  const [selected, setSelected] = useState<string | null>(null);
  const key = selected ?? currentKey;
  const tx = useTransactions('', '', { cardId: id, statementKey: key ?? '__none__' });
  const del = useDeleteTransaction();
  const pay = usePayStatement();
  const [payAccount, setPayAccount] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState<string | null>(null);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/financas'));
  if (cards.isPending || statements.isPending) {
    return (
      <Screen title="Cartão">
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }
  if (!card || !cycle || !key) {
    return (
      <Screen title="Cartão">
        <Text tone="danger">Cartão não encontrado.</Text>
        <Button label="Voltar" variant="secondary" icon={ArrowLeft} onPress={back} />
      </Screen>
    );
  }

  const mine = (statements.data ?? []).filter((s) => s.card_id === card.id);
  const keys = [...new Set([...mine.map((s) => s.statement_key), currentKey!])].sort();
  const st = mine.find((s) => s.statement_key === key) ?? { purchases_cents: 0, paid_cents: 0, open_cents: 0 };
  const info = statementByKey(cycle, key);
  const closed = civilToIso(today) >= civilToIso(info.closing);
  const open = splitMoney(formatBRL(Math.max(0, st.open_cents)));
  const catName = new Map((categories.data ?? []).map((c) => [c.id, c.name]));
  const amountText = payAmount ?? formatBRL(Math.max(0, st.open_cents)).replace(/^R\$\s?/, '');
  const amountCents = parseBRL(amountText);

  return (
    <Screen title={card.name}>
      <View style={styles.chips}>
        {keys.map((k) => (
          <Chip
            key={k}
            label={`${k.slice(5)}/${k.slice(2, 4)}${k === currentKey ? ' · atual' : ''}`}
            selected={k === key}
            onPress={() => {
              setSelected(k);
              setPayAmount(null);
            }}
          />
        ))}
      </View>

      <Card highlight={key === currentKey}>
        <Text variant="overline" tone="muted">
          {closed ? 'Fatura fechada' : 'Fatura aberta'} · fecha {fmtDay(info.closing)} · vence {fmtDay(info.due)}
        </Text>
        <BigNumber main={open.main} fraction={open.fraction} size="display" />
        <Text variant="caption" tone="muted">
          Compras {formatBRL(st.purchases_cents)} · pago {formatBRL(st.paid_cents)}
        </Text>
        {card.limit_cents ? (
          <Text variant="caption" tone="faint">
            Limite {formatBRL(card.limit_cents)}
          </Text>
        ) : null}
      </Card>

      {st.open_cents > 0 ? (
        <Card title="Registrar pagamento">
          <Text variant="caption" tone="faint">
            Só registra no Vyron que você pagou (sai do saldo da conta escolhida). Não paga nada de verdade.
          </Text>
          <View style={styles.chips}>
            {(accounts.data ?? []).map((a) => (
              <Chip key={a.id} label={a.name} selected={payAccount === a.id} onPress={() => setPayAccount(a.id)} />
            ))}
          </View>
          <TextField
            label="Valor pago (R$)"
            value={amountText}
            onChangeText={setPayAmount}
            keyboardType="decimal-pad"
            error={amountCents === null || amountCents === 0 ? 'Informe o valor' : null}
          />
          {pay.isError ? <Text tone="danger">Não foi possível registrar.</Text> : null}
          <Button
            label="Registrar pagamento"
            icon={Check}
            disabled={!payAccount || !amountCents}
            loading={pay.isPending}
            onPress={() =>
              payAccount &&
              amountCents &&
              pay.mutate(
                { cardId: card.id, cardName: card.name, statementKey: key, accountId: payAccount, amountCents, date: civilToIso(today) },
                { onSuccess: () => setPayAmount(null) },
              )
            }
          />
        </Card>
      ) : null}

      <Card title="Lançamentos desta fatura">
        {tx.isPending ? <ActivityIndicator color={colors.accent} /> : null}
        {tx.data?.length === 0 ? <Text tone="muted">Nada nesta fatura.</Text> : null}
        {tx.data?.map((t) => (
          <TransactionRow
            key={t.id}
            tx={t}
            categoryName={t.category_id ? catName.get(t.category_id) : undefined}
            onDelete={() =>
              confirmAction(
                'Excluir lançamento',
                t.installment_plan_id ? 'É uma compra parcelada: todas as parcelas serão excluídas.' : `Excluir "${t.description}"?`,
                'Excluir',
                () => del.mutate(t),
              )
            }
          />
        ))}
      </Card>

      <Button label="Voltar" variant="secondary" icon={ArrowLeft} onPress={back} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
