import { annualMonthlyProvision, formatBRL, parseBRL, today as todayIn } from '@vyron/core';
import { Pencil, Plus, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { type AnnualExpense, useAnnualExpenses, useDeleteAnnual, useSaveAnnual } from '@/features/finance/api';
import { moneyInput } from '@/features/finance/CategoryPicker';
import { useProfile } from '@/features/profile/useProfile';
import { confirmAction } from '@/lib/confirm';
import { Button, Card, Chip, IconButton, Screen, SkeletonCard, Text, TextField, useToast } from '@/ui/components';
import { bucketColors, colors, radius, space } from '@/ui/tokens';

const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

export default function ContasAnuaisScreen() {
  const tz = useProfile().data?.timezone ?? 'America/Sao_Paulo';
  const today = todayIn(tz);
  const list = useAnnualExpenses();
  const del = useDeleteAnnual();
  const toast = useToast();
  const [editing, setEditing] = useState<AnnualExpense | 'new' | null>(null);

  // ordena pelo próximo vencimento a partir do mês atual
  const sorted = [...(list.data ?? [])].sort((a, b) => ((a.due_month - today.month + 12) % 12) - ((b.due_month - today.month + 12) % 12));
  const monthTotal = sorted.reduce((s, e) => s + annualMonthlyProvision(e, today), 0);

  return (
    <Screen title="Contas anuais" right={<IconButton icon={Plus} label="Nova conta anual" onPress={() => setEditing('new')} variant="primary" />}>
      <Text variant="caption" tone="muted">
        IPVA, IPTU, seguro, matrícula: contas de uma vez por ano viram um pouco por mês. O valor a guardar já sai do seu Livre, para não haver susto no vencimento.
      </Text>

      {editing ? <AnnualForm item={editing === 'new' ? null : editing} onDone={() => setEditing(null)} /> : null}
      {list.isPending ? <SkeletonCard /> : null}
      {list.isError ? <Text tone="danger">Não foi possível carregar.</Text> : null}

      {sorted.length ? (
        <Card>
          <Text variant="overline" tone="muted">
            Guardar este mês
          </Text>
          <Text variant="title">{formatBRL(monthTotal)}</Text>
        </Card>
      ) : null}

      {list.data?.length === 0 && !editing ? (
        <Card>
          <Text tone="muted">Nenhuma conta anual. Cadastre as que você paga uma vez por ano para o Vyron distribuir ao longo dos meses.</Text>
          <Button label="Cadastrar conta anual" icon={Plus} onPress={() => setEditing('new')} />
        </Card>
      ) : null}

      {sorted.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.carousel}>
          {sorted.map((e) => {
            const months = ((e.due_month - today.month + 12) % 12) + 1;
            return (
              <View key={e.id} style={[styles.ticket, !e.active && { opacity: 0.5 }]}>
                <View style={styles.ticketHead}>
                  <Text variant="overline" style={{ color: colors.bg }}>
                    {MONTHS[e.due_month - 1]}
                  </Text>
                  <View style={styles.ticketActions}>
                    <Pressable accessibilityRole="button" accessibilityLabel={`Editar ${e.name}`} onPress={() => setEditing(e)} hitSlop={8}>
                      <Pencil color={colors.bg} size={16} />
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Excluir ${e.name}`}
                      hitSlop={8}
                      onPress={() => confirmAction('Excluir conta anual', `Excluir "${e.name}"?`, 'Excluir', () => del.mutate(e.id, { onSuccess: () => toast.success('Conta anual excluída') }))}
                    >
                      <Trash2 color={colors.bg} size={16} />
                    </Pressable>
                  </View>
                </View>
                <Text variant="heading" style={{ color: colors.bg }} numberOfLines={2}>
                  {e.name}
                </Text>
                <Text variant="caption" style={{ color: colors.surface1 }}>
                  {formatBRL(e.amount_cents)} no ano
                </Text>
                <View style={{ flex: 1 }} />
                <Text variant="caption" style={{ color: colors.surface1 }}>
                  Guardar
                </Text>
                <Text variant="title" style={{ color: colors.bg }}>
                  {formatBRL(annualMonthlyProvision(e, today))}
                  <Text variant="caption" style={{ color: colors.surface1 }}>
                    {' '}
                    por mês
                  </Text>
                </Text>
                <Text variant="caption" style={{ color: colors.surface1 }}>
                  {months === 1 ? 'vence este mês' : `${months} meses até ${SHORT[e.due_month - 1]}`}
                </Text>
              </View>
            );
          })}
        </ScrollView>
      ) : null}
      {sorted.length > 1 ? (
        <Text variant="caption" tone="faint" style={{ textAlign: 'right' }}>
          ← arraste →
        </Text>
      ) : null}
      <Text variant="caption" tone="faint">
        A conta: valor ÷ meses até o vencimento, contando o mês atual. Quando pagar, lance normalmente em Lançamentos ou em Contas a pagar.
      </Text>
    </Screen>
  );
}

function AnnualForm({ item, onDone }: { item: AnnualExpense | null; onDone: () => void }) {
  const save = useSaveAnnual();
  const toast = useToast();
  const [name, setName] = useState(item?.name ?? '');
  const [amount, setAmount] = useState(item ? moneyInput(item.amount_cents) : '');
  const [month, setMonth] = useState<number | null>(item?.due_month ?? null);
  const cents = parseBRL(amount);
  const valid = name.trim().length > 0 && Boolean(cents) && month !== null;
  return (
    <Card title={item ? 'Editar conta anual' : 'Nova conta anual'} highlight>
      <TextField label="Nome" value={name} onChangeText={setName} maxLength={80} placeholder="Ex.: IPVA, IPTU, seguro do carro" />
      <TextField label="Valor no ano (R$)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="2.520,00" />
      <Text variant="label" tone="muted">
        Mês do vencimento
      </Text>
      <View style={styles.chips}>
        {SHORT.map((m, i) => (
          <Chip key={m} label={m} selected={month === i + 1} onPress={() => setMonth(i + 1)} />
        ))}
      </View>
      {save.isError ? <Text tone="danger">Não foi possível salvar.</Text> : null}
      <View style={styles.actions}>
        <Button label="Cancelar" variant="ghost" compact onPress={onDone} />
        <Button
          label="Salvar"
          compact
          disabled={!valid}
          loading={save.isPending}
          onPress={() =>
            valid &&
            save.mutate(
              { id: item?.id ?? null, input: { name: name.trim(), amount_cents: cents!, due_month: month!, category_id: item?.category_id ?? null, active: item?.active ?? true } },
              { onSuccess: () => (toast.success(item ? 'Conta anual atualizada' : 'Conta anual cadastrada'), onDone()) },
            )
          }
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  carousel: { gap: space.md, paddingRight: space.lg },
  ticket: { width: 220, minHeight: 230, padding: space.lg, borderRadius: radius.lg, backgroundColor: bucketColors.anuais, gap: 4 },
  ticketHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  ticketActions: { flexDirection: 'row', gap: space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  actions: { flexDirection: 'row', gap: space.md, justifyContent: 'flex-end' },
});
