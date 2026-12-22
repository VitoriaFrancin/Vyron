import { civilToIso, parseBRL, today as todayIn } from '@vyron/core';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { type RecurringRule, useAccounts, useCards, useCategories, useSaveRecurring } from '@/features/finance/api';
import { CategoryPicker, moneyInput } from '@/features/finance/CategoryPicker';
import { DateField } from '@/features/planner/DateTimeFields';
import { useProfile } from '@/features/profile/useProfile';
import { Button, Card, Chip, Text, TextField, useToast } from '@/ui/components';
import { space } from '@/ui/tokens';

/** Formulário de recorrência (usado em Recorrências e Assinaturas). */
export function RuleForm({ rule, onDone, subscriptionDefault = false }: { rule: RecurringRule | null; onDone: () => void; subscriptionDefault?: boolean }) {
  const tz = useProfile().data?.timezone ?? 'America/Sao_Paulo';
  const accounts = useAccounts();
  const cards = useCards();
  const categories = useCategories();
  const save = useSaveRecurring();
  const toast = useToast();
  const [type, setType] = useState<'expense' | 'income'>(rule?.type ?? 'expense');
  const [description, setDescription] = useState(rule?.description ?? '');
  const [amount, setAmount] = useState(rule ? moneyInput(rule.amount_cents) : '');
  const [day, setDay] = useState(rule ? String(rule.day_of_month) : '');
  const [source, setSource] = useState<{ kind: 'account' | 'card'; id: string } | null>(
    rule ? (rule.card_id ? { kind: 'card', id: rule.card_id } : { kind: 'account', id: rule.account_id! }) : null,
  );
  const [category, setCategory] = useState<string | null>(rule?.category_id ?? null);
  const [start, setStart] = useState<string | null>(rule?.start_date ?? civilToIso(todayIn(tz)));
  const [end, setEnd] = useState<string | null>(rule?.end_date ?? null);
  const [subscription, setSubscription] = useState(rule?.subscription ?? subscriptionDefault);
  const cents = parseBRL(amount);
  const dayN = Number(day);
  const valid = description.trim() && cents && dayN >= 1 && dayN <= 31 && source && start && (!end || end >= start);

  return (
    <Card title={rule ? 'Editar recorrência' : 'Nova recorrência'} highlight>
      <View style={styles.chips}>
        <Chip
          label="Despesa"
          selected={type === 'expense'}
          onPress={() => {
            setType('expense');
            setCategory(null);
          }}
        />
        <Chip
          label="Receita"
          selected={type === 'income'}
          onPress={() => {
            setType('income');
            setCategory(null);
            setSubscription(false);
            if (source?.kind === 'card') setSource(null);
          }}
        />
      </View>
      {type === 'expense' ? (
        <View style={styles.chips}>
          <Chip label="Assinatura" selected={subscription} onPress={() => setSubscription(!subscription)} />
          <Text variant="caption" tone="faint" style={{ flex: 1, alignSelf: 'center' }}>
            Streaming, apps, academia… aparecem em Assinaturas
          </Text>
        </View>
      ) : null}
      <TextField label="Descrição" value={description} onChangeText={setDescription} maxLength={200} placeholder="Ex.: Salário, Netflix, Academia" />
      <View style={styles.formActions}>
        <View style={{ flex: 1 }}>
          <TextField label="Valor (R$)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0,00" />
        </View>
        <View style={{ width: 110 }}>
          <TextField label="Todo dia" value={day} onChangeText={setDay} keyboardType="number-pad" maxLength={2} placeholder="5" />
        </View>
      </View>
      {dayN > 28 ? (
        <Text variant="caption" tone="faint">
          Nos meses sem o dia {dayN}, lança no último dia do mês.
        </Text>
      ) : null}
      <Text variant="label" tone="muted">
        {type === 'income' ? 'Entra em' : 'Pago com'}
      </Text>
      <View style={styles.chips}>
        {(accounts.data ?? []).map((a) => (
          <Chip key={a.id} label={a.name} selected={source?.kind === 'account' && source.id === a.id} onPress={() => setSource({ kind: 'account', id: a.id })} />
        ))}
        {type === 'expense'
          ? (cards.data ?? []).map((c) => (
              <Chip key={c.id} label={`💳 ${c.name}`} selected={source?.kind === 'card' && source.id === c.id} onPress={() => setSource({ kind: 'card', id: c.id })} />
            ))
          : null}
      </View>
      <Text variant="label" tone="muted">
        Categoria
      </Text>
      <CategoryPicker categories={categories.data ?? []} kind={type} value={category} onChange={setCategory} />
      <DateField label="Começa em" value={start} onChange={setStart} />
      <DateField label="Termina em (opcional)" value={end} onChange={setEnd} />
      {rule ? (
        <Text variant="caption" tone="faint">
          Mudanças valem para os próximos lançamentos; os já feitos não mudam.
        </Text>
      ) : (
        <Text variant="caption" tone="faint">
          Se o início for no passado, os meses anteriores também são lançados.
        </Text>
      )}
      {save.isError ? <Text tone="danger">Não foi possível salvar.</Text> : null}
      <View style={styles.formActions}>
        <Button label="Cancelar" variant="ghost" compact onPress={onDone} />
        <Button
          label="Salvar"
          compact
          disabled={!valid}
          loading={save.isPending}
          onPress={() =>
            valid &&
            save.mutate(
              {
                id: rule?.id ?? null,
                input: {
                  type,
                  description: description.trim(),
                  amount_cents: cents!,
                  day_of_month: dayN,
                  account_id: source!.kind === 'account' ? source!.id : null,
                  card_id: source!.kind === 'card' ? source!.id : null,
                  category_id: category,
                  start_date: start!,
                  end_date: end,
                  subscription: type === 'expense' && subscription,
                },
              },
              { onSuccess: () => (toast.success(rule ? 'Recorrência atualizada' : 'Recorrência criada'), onDone()) },
            )
          }
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  formActions: { flexDirection: 'row', gap: space.md, justifyContent: 'flex-end', alignItems: 'flex-end' },
});
