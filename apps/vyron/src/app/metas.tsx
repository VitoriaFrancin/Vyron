import { civilFromIso, civilToIso, formatBRL, parseBRL, today as todayIn } from '@vyron/core';
import { router } from 'expo-router';
import { Archive, ArrowLeft, Minus, Pencil, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { type GoalDetail, useAccounts, useAddContribution, useArchiveGoal, useGoals, useSaveGoal } from '@/features/finance/api';
import { moneyInput } from '@/features/finance/CategoryPicker';
import { DateField } from '@/features/planner/DateTimeFields';
import { useProfile } from '@/features/profile/useProfile';
import { confirmAction } from '@/lib/confirm';
import { Button, Card, Chip, Screen, Text, TextField } from '@/ui/components';
import { colors, radius, space } from '@/ui/tokens';

/** Meses inteiros entre hoje e o prazo (mínimo 1). */
function monthsUntil(todayIso: string, deadline: string) {
  const a = civilFromIso(todayIso);
  const b = civilFromIso(deadline);
  return Math.max(1, (b.year - a.year) * 12 + (b.month - a.month));
}

export default function MetasScreen() {
  const tz = useProfile().data?.timezone ?? 'America/Sao_Paulo';
  const todayIso = civilToIso(todayIn(tz));
  const goals = useGoals();
  const archive = useArchiveGoal();
  const [editing, setEditing] = useState<GoalDetail | 'new' | null>(null);
  const [contributing, setContributing] = useState<{ id: string; sign: 1 | -1 } | null>(null);
  const month = todayIso.slice(0, 7);

  return (
    <Screen
      title="Metas de economia"
      right={
        <Pressable accessibilityRole="button" accessibilityLabel="Nova meta" onPress={() => setEditing('new')} style={styles.add}>
          <Plus color={colors.text} size={20} />
        </Pressable>
      }
    >
      <Text variant="caption" tone="muted">
        O aporte mensal planejado é descontado do "disponível para gastar" até você registrar o aporte do mês. Contas do tipo Poupança não entram no disponível.
      </Text>
      {editing ? <GoalForm goal={editing === 'new' ? null : editing} onDone={() => setEditing(null)} /> : null}
      {goals.isPending ? <ActivityIndicator color={colors.accent} /> : null}
      {goals.isError ? <Text tone="danger">Não foi possível carregar.</Text> : null}
      {goals.data?.length === 0 && !editing ? (
        <Card>
          <Text tone="muted">Nenhuma meta. Ex.: reserva de emergência, viagem, notebook novo.</Text>
          <Button label="Criar meta" icon={Plus} onPress={() => setEditing('new')} />
        </Card>
      ) : null}

      {goals.data?.map((g) => {
        const ratio = Math.min(1, Math.max(0, g.saved_cents / g.target_cents));
        const missing = Math.max(0, g.target_cents - g.saved_cents);
        const thisMonth = g.contributions.filter((c) => c.date.startsWith(month)).reduce((s, c) => s + c.amount_cents, 0);
        const needed = g.deadline && missing > 0 ? Math.ceil(missing / monthsUntil(todayIso, g.deadline)) : null;
        return (
          <Card
            key={g.id}
            title={g.name}
            right={
              <View style={styles.icons}>
                <Pressable accessibilityRole="button" accessibilityLabel={`Editar ${g.name}`} onPress={() => setEditing(g)} hitSlop={8}>
                  <Pencil color={colors.textMuted} size={16} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Arquivar ${g.name}`}
                  hitSlop={8}
                  onPress={() => confirmAction('Arquivar meta', `"${g.name}" sai da lista. O histórico fica guardado.`, 'Arquivar', () => archive.mutate(g.id))}
                >
                  <Archive color={colors.textMuted} size={16} />
                </Pressable>
              </View>
            }
          >
            <View style={styles.between}>
              <Text variant="heading">{formatBRL(g.saved_cents)}</Text>
              <Text tone="muted">de {formatBRL(g.target_cents)}</Text>
            </View>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${ratio * 100}%` }]} />
            </View>
            <Text variant="caption" tone="muted">
              {missing === 0 ? 'Meta atingida 🎉' : `Faltam ${formatBRL(missing)}`}
              {g.deadline ? ` · prazo ${g.deadline.slice(8, 10)}/${g.deadline.slice(5, 7)}/${g.deadline.slice(0, 4)}` : ''}
              {needed ? ` · ${formatBRL(needed)}/mês para chegar lá` : ''}
            </Text>
            {g.monthly_plan_cents ? (
              <Text variant="caption" tone={thisMonth >= g.monthly_plan_cents ? 'success' : 'faint'}>
                Plano: {formatBRL(g.monthly_plan_cents)}/mês · neste mês: {formatBRL(Math.max(0, thisMonth))}
              </Text>
            ) : null}
            <View style={styles.icons}>
              <Button label="Guardar" compact icon={Plus} onPress={() => setContributing({ id: g.id, sign: 1 })} />
              <Button label="Resgatar" compact variant="secondary" icon={Minus} onPress={() => setContributing({ id: g.id, sign: -1 })} />
            </View>
            {contributing?.id === g.id ? <ContributionForm goal={g} sign={contributing.sign} today={todayIso} onDone={() => setContributing(null)} /> : null}
          </Card>
        );
      })}
      {archive.isError ? <Text tone="danger">Não foi possível arquivar.</Text> : null}
      <Button label="Voltar" variant="secondary" icon={ArrowLeft} onPress={() => (router.canGoBack() ? router.back() : router.replace('/financas'))} />
    </Screen>
  );
}

function ContributionForm({ goal, sign, today, onDone }: { goal: GoalDetail; sign: 1 | -1; today: string; onDone: () => void }) {
  const accounts = useAccounts();
  const add = useAddContribution();
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState<string | null>(today);
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const cents = parseBRL(amount);
  const all = accounts.data ?? [];
  const savings = all.filter((a) => a.kind === 'savings');
  const others = all.filter((a) => a.kind !== 'savings');
  const halfTransfer = (from === null) !== (to === null);
  const valid = Boolean(cents) && date && !halfTransfer && !(sign === -1 && cents! > goal.saved_cents);

  return (
    <View style={styles.form}>
      <TextField label={sign === 1 ? 'Quanto guardou (R$)' : 'Quanto resgatou (R$)'} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0,00" />
      {sign === -1 && cents && cents > goal.saved_cents ? (
        <Text variant="caption" tone="danger">
          Maior que o guardado ({formatBRL(goal.saved_cents)}).
        </Text>
      ) : null}
      <DateField label="Data" value={date} onChange={setDate} />
      {savings.length ? (
        <>
          <Text variant="label" tone="muted">
            Mover dinheiro entre contas (opcional)
          </Text>
          <Text variant="caption" tone="faint">
            {sign === 1 ? 'De' : 'Para'}:
          </Text>
          <View style={styles.chips}>
            {others.map((a) => (
              <Chip key={a.id} label={a.name} selected={from === a.id} onPress={() => setFrom(from === a.id ? null : a.id)} />
            ))}
          </View>
          <Text variant="caption" tone="faint">
            {sign === 1 ? 'Para a poupança' : 'Saindo da poupança'}:
          </Text>
          <View style={styles.chips}>
            {savings.map((a) => (
              <Chip key={a.id} label={a.name} selected={to === a.id} onPress={() => setTo(to === a.id ? null : a.id)} />
            ))}
          </View>
          {halfTransfer ? (
            <Text variant="caption" tone="danger">
              Escolha as duas contas, ou nenhuma.
            </Text>
          ) : null}
        </>
      ) : (
        <Text variant="caption" tone="faint">
          Dica: cadastre uma conta do tipo Poupança para registrar a transferência junto com o aporte.
        </Text>
      )}
      {add.isError ? <Text tone="danger">Não foi possível registrar.</Text> : null}
      <View style={styles.formActions}>
        <Button label="Cancelar" variant="ghost" compact onPress={onDone} />
        <Button
          label="Registrar"
          compact
          disabled={!valid}
          loading={add.isPending}
          onPress={() => valid && add.mutate({ goalId: goal.id, amountCents: sign * cents!, date: date!, fromAccount: from, toAccount: to }, { onSuccess: onDone })}
        />
      </View>
    </View>
  );
}

function GoalForm({ goal, onDone }: { goal: GoalDetail | null; onDone: () => void }) {
  const save = useSaveGoal();
  const [name, setName] = useState(goal?.name ?? '');
  const [target, setTarget] = useState(goal ? moneyInput(goal.target_cents) : '');
  const [plan, setPlan] = useState(goal?.monthly_plan_cents ? moneyInput(goal.monthly_plan_cents) : '');
  const [deadline, setDeadline] = useState<string | null>(goal?.deadline ?? null);
  const targetCents = parseBRL(target);
  const planCents = plan.trim() ? parseBRL(plan) : null;
  const valid = name.trim() && targetCents && !(plan.trim() && !planCents);
  return (
    <Card title={goal ? 'Editar meta' : 'Nova meta'} highlight>
      <TextField label="Nome" value={name} onChangeText={setName} maxLength={80} placeholder="Ex.: Reserva de emergência" />
      <TextField label="Valor alvo (R$)" value={target} onChangeText={setTarget} keyboardType="decimal-pad" placeholder="10.000,00" />
      <TextField label="Aporte mensal planejado (opcional)" value={plan} onChangeText={setPlan} keyboardType="decimal-pad" placeholder="500,00" />
      <DateField label="Prazo (opcional)" value={deadline} onChange={setDeadline} />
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
            save.mutate({ id: goal?.id ?? null, input: { name: name.trim(), target_cents: targetCents!, monthly_plan_cents: planCents, deadline } }, { onSuccess: onDone })
          }
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  add: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.petrol, alignItems: 'center', justifyContent: 'center' },
  between: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  icons: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  track: { height: 8, borderRadius: radius.pill, backgroundColor: colors.surface3, overflow: 'hidden' },
  fill: { height: 8, borderRadius: radius.pill, backgroundColor: colors.accent },
  form: { gap: space.md, paddingVertical: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  formActions: { flexDirection: 'row', gap: space.md, justifyContent: 'flex-end' },
});
