import { civilFromIso, civilToIso, formatBRL, installmentRows, parseBRL, statementFor, today as todayIn, transactionInputSchema } from '@vyron/core';
import { router } from 'expo-router';
import { ArrowLeft, Check } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useAccounts, useCards, useCategories, useCreateTransaction } from '@/features/finance/api';
import { DateField } from '@/features/planner/DateTimeFields';
import { useProfile } from '@/features/profile/useProfile';
import { Button, Card, Chip, Screen, Text, TextField } from '@/ui/components';
import { colors, space } from '@/ui/tokens';

type Kind = 'expense' | 'income' | 'transfer';
const KIND_LABEL: Record<Kind, string> = { expense: 'Despesa', income: 'Receita', transfer: 'Transferência' };
const monthLabel = (key: string) => `${key.slice(5)}/${key.slice(0, 4)}`;

export default function LancamentoScreen() {
  const tz = useProfile().data?.timezone ?? 'America/Sao_Paulo';
  const accounts = useAccounts();
  const cards = useCards();
  const categories = useCategories();
  const create = useCreateTransaction();

  const [type, setType] = useState<Kind>('expense');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState<string | null>(civilToIso(todayIn(tz)));
  const [source, setSource] = useState<{ kind: 'account' | 'card'; id: string } | null>(null);
  const [toAccount, setToAccount] = useState<string | null>(null);
  const [parentCat, setParentCat] = useState<string | null>(null);
  const [subCat, setSubCat] = useState<string | null>(null);
  const [installments, setInstallments] = useState('1');
  const [tags, setTags] = useState('');

  const back = () => (router.canGoBack() ? router.back() : router.replace('/financas'));
  if (accounts.isPending || cards.isPending || categories.isPending) {
    return (
      <Screen title="Novo lançamento">
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }
  if (accounts.isError || cards.isError || categories.isError) {
    return (
      <Screen title="Novo lançamento">
        <Text tone="danger">Não foi possível carregar contas e categorias.</Text>
        <Button label="Voltar" variant="secondary" icon={ArrowLeft} onPress={back} />
      </Screen>
    );
  }

  const amountCents = parseBRL(amount);
  const card = source?.kind === 'card' ? (cards.data.find((c) => c.id === source.id) ?? null) : null;
  const nInst = card ? Math.max(1, Number(installments) || 1) : 1;
  const tagList = tags
    .split(/[,\s]+/)
    .map((t) => t.replace(/^#/, ''))
    .filter(Boolean);
  const catKind = type === 'income' ? 'income' : 'expense';
  const parents = categories.data.filter((c) => c.kind === catKind && !c.parent_id);
  const subs = parentCat ? categories.data.filter((c) => c.parent_id === parentCat) : [];

  const input = {
    type,
    amount_cents: amountCents ?? 0,
    description,
    date: date ?? '',
    account_id: source?.kind === 'account' ? source.id : null,
    card_id: card?.id ?? null,
    to_account_id: type === 'transfer' ? toAccount : null,
    category_id: type === 'transfer' ? null : (subCat ?? parentCat),
    installments: nInst,
    tags: tagList,
  };
  const parsed = transactionInputSchema.safeParse(input);
  const firstIssue = parsed.success ? null : parsed.error.issues[0]?.message;

  const preview =
    card && amountCents && date
      ? nInst > 1 && nInst <= 48
        ? (() => {
            const rows = installmentRows({ closingDay: card.closing_day, dueDay: card.due_day }, civilFromIso(date), amountCents, nInst);
            return `${nInst}× (${formatBRL(rows[0]!.cents)}${rows[0]!.cents !== rows[1]!.cents ? ` a 1ª, ${formatBRL(rows[1]!.cents)} as demais` : ''}) · da fatura ${monthLabel(rows[0]!.statement)} à ${monthLabel(rows[rows.length - 1]!.statement)}`;
          })()
        : `Entra na fatura ${monthLabel(statementFor({ closingDay: card.closing_day, dueDay: card.due_day }, civilFromIso(date)).key)}`
      : null;

  function changeType(k: Kind) {
    setType(k);
    setParentCat(null);
    setSubCat(null);
    if (k !== 'expense' && source?.kind === 'card') setSource(null);
  }

  function onSave() {
    if (!parsed.success) return;
    create.mutate({ input: parsed.data, card }, { onSuccess: back });
  }

  const noSources = accounts.data.length === 0 && cards.data.length === 0;

  return (
    <Screen title="Novo lançamento">
      {noSources ? (
        <Card>
          <Text>Antes, cadastre uma conta ou um cartão.</Text>
          <Button label="Cadastrar" onPress={() => router.replace('/contas')} />
        </Card>
      ) : null}

      <Card>
        <View style={styles.chips}>
          {(Object.keys(KIND_LABEL) as Kind[]).map((k) => (
            <Chip key={k} label={KIND_LABEL[k]} selected={type === k} onPress={() => changeType(k)} />
          ))}
        </View>
        <TextField
          label="Valor (R$)"
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          placeholder="0,00"
          autoFocus
          error={amount.trim() && amountCents === null ? 'Use o formato 1.234,56' : null}
        />
        <TextField label="Descrição" value={description} onChangeText={setDescription} maxLength={190} placeholder="Ex.: Mercado, Uber, Salário" />
        <DateField label="Data" value={date} onChange={setDate} />
      </Card>

      <Card title={type === 'transfer' ? 'De' : type === 'income' ? 'Entra em' : 'Pago com'}>
        <View style={styles.chips}>
          {accounts.data.map((a) => (
            <Chip key={a.id} label={a.name} selected={source?.kind === 'account' && source.id === a.id} onPress={() => setSource({ kind: 'account', id: a.id })} />
          ))}
          {type === 'expense'
            ? cards.data.map((c) => (
                <Chip key={c.id} label={`💳 ${c.name}`} selected={source?.kind === 'card' && source.id === c.id} onPress={() => setSource({ kind: 'card', id: c.id })} />
              ))
            : null}
        </View>
        {card ? (
          <TextField label="Parcelas" value={installments} onChangeText={setInstallments} keyboardType="number-pad" maxLength={2} placeholder="1" />
        ) : null}
        {preview ? (
          <Text variant="caption" tone="muted">
            {preview}
          </Text>
        ) : null}
      </Card>

      {type === 'transfer' ? (
        <Card title="Para">
          <View style={styles.chips}>
            {accounts.data
              .filter((a) => !(source?.kind === 'account' && source.id === a.id))
              .map((a) => (
                <Chip key={a.id} label={a.name} selected={toAccount === a.id} onPress={() => setToAccount(a.id)} />
              ))}
          </View>
        </Card>
      ) : (
        <Card title="Categoria">
          <View style={styles.chips}>
            {parents.map((c) => (
              <Chip
                key={c.id}
                label={c.name}
                selected={parentCat === c.id}
                onPress={() => {
                  setParentCat(parentCat === c.id ? null : c.id);
                  setSubCat(null);
                }}
              />
            ))}
          </View>
          {subs.length ? (
            <View style={styles.chips}>
              {subs.map((c) => (
                <Chip key={c.id} label={c.name} tone="accent" selected={subCat === c.id} onPress={() => setSubCat(subCat === c.id ? null : c.id)} />
              ))}
            </View>
          ) : null}
        </Card>
      )}

      <Card>
        <TextField label="Tags (opcional)" value={tags} onChangeText={setTags} autoCapitalize="none" placeholder="viagem, presente" />
      </Card>

      {!parsed.success && amount && description && firstIssue ? (
        <Text variant="caption" tone="muted">
          {firstIssue}
        </Text>
      ) : null}
      {create.isError ? <Text tone="danger">Não foi possível salvar. Tente de novo.</Text> : null}
      <Button label="Salvar lançamento" icon={Check} disabled={!parsed.success} loading={create.isPending} onPress={onSave} />
      <Button label="Cancelar" variant="secondary" icon={ArrowLeft} onPress={back} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
