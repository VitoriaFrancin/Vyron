import { accountInputSchema, cardInputSchema, formatBRL, parseBRL } from '@vyron/core';
import { router } from 'expo-router';
import { Archive, ArrowLeft, CreditCard, Landmark, Pencil, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { type Account, type CreditCard as Card_, useAccounts, useArchive, useBalances, useCards, useSaveAccount, useSaveCard } from '@/features/finance/api';
import { confirmAction } from '@/lib/confirm';
import { Button, Card, Chip, Screen, Text, TextField } from '@/ui/components';
import { colors, space } from '@/ui/tokens';

const KIND_LABEL = { checking: 'Corrente', savings: 'Poupança', cash: 'Dinheiro', other: 'Outra' } as const;

/** Lê "1.234,56", "-50" ou "" (vazio = 0). Retorna null se inválido. */
function parseSigned(text: string): number | null {
  const t = text.trim();
  if (!t) return 0;
  const neg = t.startsWith('-');
  const v = parseBRL(neg ? t.slice(1) : t);
  return v === null ? null : neg ? -v : v;
}
const centsToInput = (c: number) => (c < 0 ? '-' : '') + formatBRL(Math.abs(c)).replace(/^R\$\s?/, '');

export default function ContasScreen() {
  const accounts = useAccounts();
  const balances = useBalances();
  const cards = useCards();
  const [editingAccount, setEditingAccount] = useState<Account | 'new' | null>(null);
  const [editingCard, setEditingCard] = useState<Card_ | 'new' | null>(null);
  const archiveAccount = useArchive('financial_accounts');
  const archiveCard = useArchive('credit_cards');

  const back = () => (router.canGoBack() ? router.back() : router.replace('/financas'));

  return (
    <Screen title="Contas e cartões">
      {accounts.isPending || cards.isPending ? <ActivityIndicator color={colors.accent} /> : null}
      {accounts.isError || cards.isError ? <Text tone="danger">Não foi possível carregar.</Text> : null}

      <Card title="Contas">
        {accounts.data?.length === 0 ? <Text tone="muted">Nenhuma conta. Adicione a conta corrente, a poupança ou a carteira (dinheiro).</Text> : null}
        {accounts.data?.map((a) =>
          editingAccount !== 'new' && editingAccount?.id === a.id ? (
            <AccountForm key={a.id} account={a} onDone={() => setEditingAccount(null)} />
          ) : (
            <View key={a.id} style={styles.row}>
              <Landmark color={colors.petrolLight} size={18} />
              <View style={{ flex: 1 }}>
                <Text>{a.name}</Text>
                <Text variant="caption" tone="faint">
                  {KIND_LABEL[a.kind]} · saldo {formatBRL(balances.data?.find((b) => b.account_id === a.id)?.balance_cents ?? a.opening_balance_cents)}
                </Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Editar ${a.name}`} onPress={() => setEditingAccount(a)} hitSlop={10}>
                <Pencil color={colors.textMuted} size={16} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Arquivar ${a.name}`}
                hitSlop={10}
                onPress={() =>
                  confirmAction('Arquivar conta', `"${a.name}" sai das listas e do saldo. Os lançamentos ficam guardados.`, 'Arquivar', () => archiveAccount.mutate(a.id))
                }
              >
                <Archive color={colors.textMuted} size={16} />
              </Pressable>
            </View>
          ),
        )}
        {editingAccount === 'new' ? (
          <AccountForm account={null} onDone={() => setEditingAccount(null)} />
        ) : (
          <Button label="Adicionar conta" variant="secondary" icon={Plus} onPress={() => setEditingAccount('new')} />
        )}
      </Card>

      <Card title="Cartões de crédito">
        {cards.data?.length === 0 ? <Text tone="muted">Nenhum cartão.</Text> : null}
        {cards.data?.map((c) =>
          editingCard !== 'new' && editingCard?.id === c.id ? (
            <CardForm key={c.id} card={c} onDone={() => setEditingCard(null)} />
          ) : (
            <View key={c.id} style={styles.row}>
              <CreditCard color={colors.petrolLight} size={18} />
              <View style={{ flex: 1 }}>
                <Text>{c.name}</Text>
                <Text variant="caption" tone="faint">
                  fecha dia {c.closing_day} · vence dia {c.due_day}
                  {c.limit_cents ? ` · limite ${formatBRL(c.limit_cents)}` : ''}
                </Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Editar ${c.name}`} onPress={() => setEditingCard(c)} hitSlop={10}>
                <Pencil color={colors.textMuted} size={16} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Arquivar ${c.name}`}
                hitSlop={10}
                onPress={() => confirmAction('Arquivar cartão', `"${c.name}" sai das listas. As faturas e compras ficam guardadas.`, 'Arquivar', () => archiveCard.mutate(c.id))}
              >
                <Archive color={colors.textMuted} size={16} />
              </Pressable>
            </View>
          ),
        )}
        {editingCard === 'new' ? (
          <CardForm card={null} onDone={() => setEditingCard(null)} />
        ) : (
          <Button label="Adicionar cartão" variant="secondary" icon={Plus} onPress={() => setEditingCard('new')} />
        )}
      </Card>

      <Button label="Voltar" variant="secondary" icon={ArrowLeft} onPress={back} />
    </Screen>
  );
}

function AccountForm({ account, onDone }: { account: Account | null; onDone: () => void }) {
  const save = useSaveAccount();
  const [name, setName] = useState(account?.name ?? '');
  const [kind, setKind] = useState<Account['kind']>(account?.kind ?? 'checking');
  const [opening, setOpening] = useState(account ? centsToInput(account.opening_balance_cents) : '');
  const openingCents = parseSigned(opening);
  const parsed = accountInputSchema.safeParse({ name, kind, opening_balance_cents: openingCents ?? NaN });

  return (
    <View style={styles.form}>
      <TextField label="Nome" value={name} onChangeText={setName} maxLength={60} placeholder="Ex.: Nubank, Carteira" />
      <View style={styles.chips}>
        {(Object.keys(KIND_LABEL) as Account['kind'][]).map((k) => (
          <Chip key={k} label={KIND_LABEL[k]} selected={kind === k} onPress={() => setKind(k)} />
        ))}
      </View>
      <TextField
        label={account ? 'Saldo inicial (no dia do cadastro)' : 'Saldo de hoje'}
        value={opening}
        onChangeText={setOpening}
        keyboardType="numbers-and-punctuation"
        placeholder="0,00"
        error={openingCents === null ? 'Use o formato 1.234,56 (negativo com -)' : null}
      />
      {account ? (
        <Text variant="caption" tone="faint">
          O saldo atual = saldo inicial + lançamentos. Mude o inicial só para corrigir o ponto de partida.
        </Text>
      ) : null}
      {save.isError ? <Text tone="danger">Não foi possível salvar.</Text> : null}
      <View style={styles.formActions}>
        <Button label="Cancelar" variant="ghost" compact onPress={onDone} />
        <Button
          label="Salvar"
          compact
          disabled={!parsed.success}
          loading={save.isPending}
          onPress={() => parsed.success && save.mutate({ id: account?.id ?? null, input: parsed.data }, { onSuccess: onDone })}
        />
      </View>
    </View>
  );
}

function CardForm({ card, onDone }: { card: Card_ | null; onDone: () => void }) {
  const save = useSaveCard();
  const [name, setName] = useState(card?.name ?? '');
  const [closing, setClosing] = useState(card ? String(card.closing_day) : '');
  const [due, setDue] = useState(card ? String(card.due_day) : '');
  const [limit, setLimit] = useState(card?.limit_cents ? centsToInput(card.limit_cents) : '');
  const limitCents = limit.trim() ? parseBRL(limit) : null;
  const parsed = cardInputSchema.safeParse({ name, closing_day: Number(closing), due_day: Number(due), limit_cents: limitCents });

  return (
    <View style={styles.form}>
      <TextField label="Nome" value={name} onChangeText={setName} maxLength={60} placeholder="Ex.: Nubank roxinho" />
      <View style={styles.formActions}>
        <View style={{ flex: 1 }}>
          <TextField label="Dia que fecha" value={closing} onChangeText={setClosing} keyboardType="number-pad" maxLength={2} placeholder="3" />
        </View>
        <View style={{ flex: 1 }}>
          <TextField label="Dia que vence" value={due} onChangeText={setDue} keyboardType="number-pad" maxLength={2} placeholder="10" />
        </View>
      </View>
      <TextField
        label="Limite (opcional)"
        value={limit}
        onChangeText={setLimit}
        keyboardType="numbers-and-punctuation"
        placeholder="5.000,00"
        error={limit.trim() && limitCents === null ? 'Use o formato 1.234,56' : null}
      />
      {save.isError ? <Text tone="danger">Não foi possível salvar.</Text> : null}
      <View style={styles.formActions}>
        <Button label="Cancelar" variant="ghost" compact onPress={onDone} />
        <Button
          label="Salvar"
          compact
          disabled={!parsed.success || Boolean(limit.trim() && limitCents === null)}
          loading={save.isPending}
          onPress={() => parsed.success && save.mutate({ id: card?.id ?? null, input: parsed.data }, { onSuccess: onDone })}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 4 },
  form: { gap: space.md, paddingVertical: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  formActions: { flexDirection: 'row', gap: space.md, justifyContent: 'flex-end' },
});
