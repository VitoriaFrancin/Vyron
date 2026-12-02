import { civilToIso, formatBRL, parseBRL, today as todayIn } from '@vyron/core';
import { router } from 'expo-router';
import { ArrowLeft, Check, Pencil, Plus, Trash2, Undo2 } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { type Bill, type BillInput, useAccounts, useBills, useCategories, useDeleteBill, usePayBill, useSaveBill, useUnpayBill } from '@/features/finance/api';
import { CategoryPicker, moneyInput } from '@/features/finance/CategoryPicker';
import { DateField } from '@/features/planner/DateTimeFields';
import { useProfile } from '@/features/profile/useProfile';
import { confirmAction } from '@/lib/confirm';
import { Button, Card, Chip, Screen, Text, TextField } from '@/ui/components';
import { colors, space } from '@/ui/tokens';

const REMIND = [
  { label: 'Sem aviso', value: null },
  { label: 'No dia', value: 0 },
  { label: '1 dia antes', value: 1 },
  { label: '3 dias antes', value: 3 },
  { label: '7 dias antes', value: 7 },
] as const;
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

export default function VencimentosScreen() {
  const tz = useProfile().data?.timezone ?? 'America/Sao_Paulo';
  const todayIso = civilToIso(todayIn(tz));
  const bills = useBills();
  const [editing, setEditing] = useState<Bill | 'new' | null>(null);
  const [paying, setPaying] = useState<string | null>(null);
  const del = useDeleteBill();
  const unpay = useUnpayBill();

  const open = (bills.data ?? []).filter((b) => !b.paid_at);
  const paid = (bills.data ?? []).filter((b) => b.paid_at).reverse();

  return (
    <Screen
      title="Contas a pagar e receber"
      right={
        <Pressable accessibilityRole="button" accessibilityLabel="Nova conta" onPress={() => setEditing('new')} style={styles.add}>
          <Plus color={colors.text} size={20} />
        </Pressable>
      }
    >
      <Text variant="caption" tone="muted">
        Boletos e valores com data (aluguel, luz, um freela a receber). Gastos que se repetem sozinhos, como assinaturas e salário, ficam em Recorrências.
      </Text>
      {editing ? <BillForm bill={editing === 'new' ? null : editing} onDone={() => setEditing(null)} /> : null}
      {bills.isPending ? <ActivityIndicator color={colors.accent} /> : null}
      {bills.isError ? <Text tone="danger">Não foi possível carregar.</Text> : null}

      <Card title="Em aberto">
        {bills.data && open.length === 0 ? <Text tone="muted">Nada em aberto.</Text> : null}
        {open.map((b) => {
          const overdue = b.due_date < todayIso;
          return (
            <View key={b.id} style={{ gap: space.sm }}>
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text>{b.description}</Text>
                  <Text variant="caption" tone={overdue ? 'danger' : b.due_date === todayIso ? 'accent' : 'faint'}>
                    {b.kind === 'payable' ? 'Pagar' : 'Receber'} · {overdue ? `venceu ${ddmm(b.due_date)}` : b.due_date === todayIso ? 'vence hoje' : `vence ${ddmm(b.due_date)}`}
                  </Text>
                </View>
                <Text tone={b.kind === 'receivable' ? 'success' : 'default'}>{formatBRL(b.amount_cents)}</Text>
              </View>
              <View style={styles.actions}>
                <Button label={b.kind === 'payable' ? 'Paguei' : 'Recebi'} compact icon={Check} onPress={() => setPaying(paying === b.id ? null : b.id)} />
                <Pressable accessibilityRole="button" accessibilityLabel={`Editar ${b.description}`} onPress={() => setEditing(b)} hitSlop={10}>
                  <Pencil color={colors.textMuted} size={16} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Excluir ${b.description}`}
                  hitSlop={10}
                  onPress={() => confirmAction('Excluir conta', `Excluir "${b.description}"?`, 'Excluir', () => del.mutate(b.id))}
                >
                  <Trash2 color={colors.textMuted} size={16} />
                </Pressable>
              </View>
              {paying === b.id ? <PayForm bill={b} today={todayIso} onDone={() => setPaying(null)} /> : null}
            </View>
          );
        })}
      </Card>

      {paid.length ? (
        <Card title="Quitadas (últimos 60 dias)">
          {paid.map((b) => (
            <View key={b.id} style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text tone="muted">{b.description}</Text>
                <Text variant="caption" tone="faint">
                  venceu {ddmm(b.due_date)} · {b.kind === 'payable' ? 'paga' : 'recebida'}
                </Text>
              </View>
              <Text tone="muted">{formatBRL(b.amount_cents)}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Desfazer ${b.description}`}
                hitSlop={10}
                onPress={() =>
                  confirmAction('Desfazer', 'Volta a conta para "em aberto" e apaga o lançamento criado ao quitar.', 'Desfazer', () => unpay.mutate(b.id))
                }
              >
                <Undo2 color={colors.textMuted} size={16} />
              </Pressable>
            </View>
          ))}
        </Card>
      ) : null}
      {del.isError || unpay.isError ? <Text tone="danger">Não foi possível concluir.</Text> : null}

      <Button label="Voltar" variant="secondary" icon={ArrowLeft} onPress={() => (router.canGoBack() ? router.back() : router.replace('/financas'))} />
    </Screen>
  );
}

function PayForm({ bill, today, onDone }: { bill: Bill; today: string; onDone: () => void }) {
  const accounts = useAccounts();
  const pay = usePayBill();
  const [account, setAccount] = useState<string | null>(bill.account_id);
  const [amount, setAmount] = useState(moneyInput(bill.amount_cents));
  const [date, setDate] = useState<string | null>(today);
  const cents = parseBRL(amount);
  return (
    <View style={styles.form}>
      <Text variant="label" tone="muted">
        {bill.kind === 'payable' ? 'Saiu de' : 'Entrou em'}
      </Text>
      <View style={styles.chips}>
        {(accounts.data ?? []).map((a) => (
          <Chip key={a.id} label={a.name} selected={account === a.id} onPress={() => setAccount(a.id)} />
        ))}
      </View>
      <TextField label="Valor (R$)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" error={!cents ? 'Informe o valor' : null} />
      <DateField label="Data" value={date} onChange={setDate} />
      {pay.isError ? <Text tone="danger">Não foi possível registrar.</Text> : null}
      <View style={styles.formActions}>
        <Button label="Cancelar" variant="ghost" compact onPress={onDone} />
        <Button
          label="Confirmar"
          compact
          disabled={!account || !cents || !date}
          loading={pay.isPending}
          onPress={() => account && cents && date && pay.mutate({ billId: bill.id, accountId: account, date, amountCents: cents }, { onSuccess: onDone })}
        />
      </View>
    </View>
  );
}

function BillForm({ bill, onDone }: { bill: Bill | null; onDone: () => void }) {
  const categories = useCategories();
  const save = useSaveBill();
  const [kind, setKind] = useState<BillInput['kind']>(bill?.kind ?? 'payable');
  const [description, setDescription] = useState(bill?.description ?? '');
  const [amount, setAmount] = useState(bill ? moneyInput(bill.amount_cents) : '');
  const [due, setDue] = useState<string | null>(bill?.due_date ?? null);
  const [category, setCategory] = useState<string | null>(bill?.category_id ?? null);
  const [remind, setRemind] = useState<number | null>(bill ? bill.remind_days_before : 1);
  const cents = parseBRL(amount);
  const valid = description.trim().length > 0 && Boolean(cents) && Boolean(due);

  return (
    <Card title={bill ? 'Editar conta' : 'Nova conta'} highlight>
      <View style={styles.chips}>
        <Chip label="A pagar" selected={kind === 'payable'} onPress={() => setKind('payable')} />
        <Chip label="A receber" selected={kind === 'receivable'} onPress={() => setKind('receivable')} />
      </View>
      <TextField label="Descrição" value={description} onChangeText={setDescription} maxLength={200} placeholder="Ex.: Aluguel, Luz, Freela" />
      <TextField label="Valor (R$)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0,00" />
      <DateField label="Vencimento" value={due} onChange={setDue} />
      <Text variant="label" tone="muted">
        Aviso no celular (às 9h)
      </Text>
      <View style={styles.chips}>
        {REMIND.map((r) => (
          <Chip key={r.label} label={r.label} selected={remind === r.value} onPress={() => setRemind(r.value)} />
        ))}
      </View>
      <Text variant="label" tone="muted">
        Categoria
      </Text>
      <CategoryPicker categories={categories.data ?? []} kind={kind === 'payable' ? 'expense' : 'income'} value={category} onChange={setCategory} />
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
              { id: bill?.id ?? null, input: { kind, description: description.trim(), amount_cents: cents!, due_date: due!, category_id: category, remind_days_before: remind } },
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
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  form: { gap: space.md, paddingVertical: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  formActions: { flexDirection: 'row', gap: space.md, justifyContent: 'flex-end' },
});
