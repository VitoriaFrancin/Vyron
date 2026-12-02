import { civilToIso, formatBRL, parseBRL, today as todayIn } from '@vyron/core';
import { router } from 'expo-router';
import { ArrowLeft, Pause, Pencil, Play, Plus, Repeat, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import {
  type RecurringRule,
  useAccounts,
  useCards,
  useCategories,
  useDeleteRecurring,
  useRecurring,
  useSaveRecurring,
  useSetRecurringActive,
} from '@/features/finance/api';
import { CategoryPicker, moneyInput } from '@/features/finance/CategoryPicker';
import { DateField } from '@/features/planner/DateTimeFields';
import { useProfile } from '@/features/profile/useProfile';
import { confirmAction } from '@/lib/confirm';
import { Button, Card, Chip, Screen, Text, TextField } from '@/ui/components';
import { colors, space } from '@/ui/tokens';

export default function RecorrenciasScreen() {
  const rules = useRecurring();
  const accounts = useAccounts();
  const cards = useCards();
  const [editing, setEditing] = useState<RecurringRule | 'new' | null>(null);
  const setActive = useSetRecurringActive();
  const del = useDeleteRecurring();
  const sourceName = (r: RecurringRule) =>
    r.card_id ? `💳 ${cards.data?.find((c) => c.id === r.card_id)?.name ?? 'cartão'}` : (accounts.data?.find((a) => a.id === r.account_id)?.name ?? 'conta');

  const total = (type: 'expense' | 'income') => (rules.data ?? []).filter((r) => r.active && r.type === type).reduce((s, r) => s + r.amount_cents, 0);

  return (
    <Screen
      title="Recorrências"
      right={
        <Pressable accessibilityRole="button" accessibilityLabel="Nova recorrência" onPress={() => setEditing('new')} style={styles.add}>
          <Plus color={colors.text} size={20} />
        </Pressable>
      }
    >
      <Text variant="caption" tone="muted">
        Lançadas sozinhas todo mês no dia escolhido (salário, aluguel em débito, assinaturas no cartão). Se num mês não acontecer, exclua o lançamento gerado.
      </Text>
      {editing ? <RuleForm rule={editing === 'new' ? null : editing} onDone={() => setEditing(null)} /> : null}
      {rules.isPending ? <ActivityIndicator color={colors.accent} /> : null}
      {rules.isError ? <Text tone="danger">Não foi possível carregar.</Text> : null}

      {rules.data?.length ? (
        <Card>
          <View style={styles.row}>
            <Text tone="muted" style={{ flex: 1 }}>
              Por mês
            </Text>
            <Text tone="success">+ {formatBRL(total('income'))}</Text>
            <Text>− {formatBRL(total('expense'))}</Text>
          </View>
        </Card>
      ) : null}

      <Card>
        {rules.data?.length === 0 ? <Text tone="muted">Nenhuma recorrência.</Text> : null}
        {rules.data?.map((r) => (
          <View key={r.id} style={styles.row}>
            <Repeat color={r.active ? colors.petrolLight : colors.textFaint} size={16} />
            <View style={{ flex: 1 }}>
              <Text tone={r.active ? 'default' : 'faint'}>{r.description}</Text>
              <Text variant="caption" tone="faint">
                dia {r.day_of_month} · {sourceName(r)}
                {r.active ? '' : ' · pausada'}
                {r.end_date ? ` · até ${r.end_date.slice(8, 10)}/${r.end_date.slice(5, 7)}/${r.end_date.slice(0, 4)}` : ''}
              </Text>
            </View>
            <Text tone={r.type === 'income' ? 'success' : 'default'}>{formatBRL(r.amount_cents)}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={`Editar ${r.description}`} onPress={() => setEditing(r)} hitSlop={8}>
              <Pencil color={colors.textMuted} size={16} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={r.active ? `Pausar ${r.description}` : `Retomar ${r.description}`}
              onPress={() => setActive.mutate({ id: r.id, active: !r.active })}
              hitSlop={8}
            >
              {r.active ? <Pause color={colors.textMuted} size={16} /> : <Play color={colors.textMuted} size={16} />}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Excluir ${r.description}`}
              hitSlop={8}
              onPress={() => confirmAction('Excluir recorrência', 'Para de lançar. Os lançamentos já feitos continuam.', 'Excluir', () => del.mutate(r.id))}
            >
              <Trash2 color={colors.textMuted} size={16} />
            </Pressable>
          </View>
        ))}
      </Card>
      {setActive.isError || del.isError ? <Text tone="danger">Não foi possível concluir.</Text> : null}

      <Button label="Voltar" variant="secondary" icon={ArrowLeft} onPress={() => (router.canGoBack() ? router.back() : router.replace('/financas'))} />
    </Screen>
  );
}

function RuleForm({ rule, onDone }: { rule: RecurringRule | null; onDone: () => void }) {
  const tz = useProfile().data?.timezone ?? 'America/Sao_Paulo';
  const accounts = useAccounts();
  const cards = useCards();
  const categories = useCategories();
  const save = useSaveRecurring();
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
            if (source?.kind === 'card') setSource(null);
          }}
        />
      </View>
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
                },
              },
              { onSuccess: onDone },
            )
          }
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  add: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.petrol, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  formActions: { flexDirection: 'row', gap: space.md, justifyContent: 'flex-end', alignItems: 'flex-end' },
});
