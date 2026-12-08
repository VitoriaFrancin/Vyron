import { router, useLocalSearchParams } from 'expo-router';
import { Archive, ArrowDown, ArrowLeft, ArrowUp, Plus, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, StyleSheet, Switch, View } from 'react-native';
import { TextInput } from '@/ui/components/TextInput';

import { routineInputSchema, useArchiveRoutine, useRoutines, useSaveRoutine } from '@/features/habits/api';
import { WeekdayPicker } from '@/features/habits/WeekdayPicker';
import { TimeField } from '@/features/planner/DateTimeFields';
import { syncReminder } from '@/features/planner/reminders';
import { useProfile } from '@/features/profile/useProfile';
import { Button, Card, Chip, Screen, Text, TextField } from '@/ui/components';
import { colors, fonts, fontSize, radius, space } from '@/ui/tokens';

type Item = { key: string; id?: string; title: string };
let counter = 0;
const newKey = () => `n${++counter}`;

export default function RotinaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'novo';
  const tz = useProfile().data?.timezone ?? 'America/Sao_Paulo';
  const routines = useRoutines();
  const existing = routines.data?.find((r) => r.id === id);
  const save = useSaveRoutine();
  const archive = useArchiveRoutine();

  const [name, setName] = useState('');
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [time, setTime] = useState<string | null>(null);
  const [reminder, setReminder] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [draft, setDraft] = useState('');
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (!existing) return;
    setName(existing.name);
    setDays(existing.weekdays);
    setTime(existing.start_time?.slice(0, 5) ?? null);
    setReminder(existing.reminder);
    setItems(existing.routine_items.map((i) => ({ key: i.id, id: i.id, title: i.title })));
  }, [existing]);

  const input = { name, weekdays: days, start_time: time, reminder, items: items.map(({ id: itemId, title }) => ({ id: itemId, title })) };
  const validation = routineInputSchema.safeParse(input);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/rotinas'));

  if (!isNew && routines.isPending) {
    return (
      <Screen title="Rotina">
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }
  if (!isNew && routines.data && !existing) {
    return (
      <Screen title="Rotina">
        <Text tone="danger">Rotina não encontrada.</Text>
        <Button label="Voltar" variant="secondary" icon={ArrowLeft} onPress={back} />
      </Screen>
    );
  }

  const move = (i: number, d: -1 | 1) => {
    const next = [...items];
    const [x] = next.splice(i, 1);
    next.splice(i + d, 0, x!);
    setItems(next);
  };
  const addItem = () => {
    if (!draft.trim()) return;
    setItems([...items, { key: newKey(), title: draft.trim() }]);
    setDraft('');
  };

  function onSave() {
    if (!validation.success) return;
    setNote(null);
    save.mutate(
      { id: isNew ? null : id, input: validation.data },
      {
        onSuccess: async (saved) => {
          try {
            const ok = await syncReminder({ kind: 'routine', id: saved.id }, saved.reminder ? 0 : null, {
              time: (saved.start_time ?? '00:00').slice(0, 5),
              weekdays: saved.weekdays,
              timezone: tz,
            });
            if (!ok) setNote('Rotina salva, mas não há próximo horário para lembrar.');
          } catch {
            setNote('Rotina salva, mas não foi possível agendar o lembrete.');
          }
          if (isNew) router.replace(`/rotina/${saved.id}`);
          else setNote((n) => n ?? 'Salvo.');
        },
      },
    );
  }

  function onArchive() {
    const go = () => archive.mutate(id, { onSuccess: back });
    const msg = 'Arquivar esta rotina? Ela some do Dia; o histórico é mantido.';
    if (Platform.OS === 'web') {
      if (window.confirm(msg)) go();
    } else {
      Alert.alert('Arquivar rotina', msg, [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Arquivar', style: 'destructive', onPress: go },
      ]);
    }
  }

  return (
    <Screen title={isNew ? 'Nova rotina' : 'Rotina'}>
      <Card>
        <TextField label="Nome" value={name} onChangeText={setName} maxLength={80} placeholder="Ex.: Manhã, Noite, Fim de semana" />
        <Text variant="label" tone="muted">Dias da semana</Text>
        <View style={styles.chips}>
          <Chip label="Dias úteis" selected={days.length === 5 && [1, 2, 3, 4, 5].every((d) => days.includes(d))} onPress={() => setDays([1, 2, 3, 4, 5])} />
          <Chip label="Fim de semana" selected={days.length === 2 && days.includes(0) && days.includes(6)} onPress={() => setDays([6, 0])} />
          <Chip label="Todos" selected={days.length === 7} onPress={() => setDays([0, 1, 2, 3, 4, 5, 6])} />
        </View>
        <WeekdayPicker value={days} onChange={setDays} />
        <TimeField label="Horário de início (opcional)" value={time} onChange={(v) => (setTime(v), !v && setReminder(false))} />
        <View style={styles.switchRow}>
          <Text style={{ flex: 1 }} tone={time ? 'default' : 'faint'}>
            Lembrete no horário
          </Text>
          <Switch
            disabled={!time}
            value={reminder}
            onValueChange={setReminder}
            trackColor={{ true: colors.petrol, false: colors.surface3 }}
            thumbColor={reminder ? colors.accent : colors.textMuted}
            accessibilityLabel="Lembrete no horário"
          />
        </View>
      </Card>

      <Card title={`Passos · ${items.length}`}>
        {items.map((it, i) => (
          <View key={it.key} style={styles.item}>
            <Text variant="label" tone="faint" style={{ width: 20 }}>
              {i + 1}.
            </Text>
            <TextInput
              value={it.title}
              onChangeText={(v) => setItems(items.map((x) => (x.key === it.key ? { ...x, title: v } : x)))}
              style={styles.itemInput}
              maxLength={120}
              accessibilityLabel={`Passo ${i + 1}`}
            />
            <Pressable accessibilityLabel="Subir" disabled={i === 0} onPress={() => move(i, -1)} hitSlop={6} style={{ opacity: i === 0 ? 0.3 : 1 }}>
              <ArrowUp color={colors.textMuted} size={18} />
            </Pressable>
            <Pressable accessibilityLabel="Descer" disabled={i === items.length - 1} onPress={() => move(i, 1)} hitSlop={6} style={{ opacity: i === items.length - 1 ? 0.3 : 1 }}>
              <ArrowDown color={colors.textMuted} size={18} />
            </Pressable>
            <Pressable accessibilityLabel={`Remover passo ${i + 1}`} onPress={() => setItems(items.filter((x) => x.key !== it.key))} hitSlop={6}>
              <X color={colors.danger} size={18} />
            </Pressable>
          </View>
        ))}
        <View style={styles.item}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Novo passo (ex.: beber água)"
            placeholderTextColor={colors.textFaint}
            onSubmitEditing={addItem}
            returnKeyType="done"
            style={styles.itemInput}
            maxLength={120}
            accessibilityLabel="Novo passo"
          />
          <Pressable accessibilityRole="button" accessibilityLabel="Adicionar passo" onPress={addItem} disabled={!draft.trim()} style={[styles.addItem, !draft.trim() && { opacity: 0.4 }]}>
            <Plus color={colors.text} size={18} />
          </Pressable>
        </View>
      </Card>

      {!validation.success && name ? <Text tone="danger">{validation.error.issues[0]?.message}</Text> : null}
      {save.isError ? <Text tone="danger">Não foi possível salvar.</Text> : null}
      {note ? <Text tone="muted">{note}</Text> : null}
      <Button label={isNew ? 'Criar rotina' : 'Salvar'} disabled={!validation.success} loading={save.isPending} onPress={onSave} />
      <Button label="Voltar" variant="secondary" icon={ArrowLeft} onPress={back} />
      {!isNew ? <Button label="Arquivar rotina" variant="danger" icon={Archive} loading={archive.isPending} onPress={onArchive} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  switchRow: { flexDirection: 'row', alignItems: 'center' },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  itemInput: {
    flex: 1,
    color: colors.text,
    fontFamily: fonts.regular,
    fontSize: fontSize.md,
    backgroundColor: colors.surface2,
    borderRadius: radius.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    minHeight: 44,
  },
  addItem: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.petrol, alignItems: 'center', justifyContent: 'center' },
});
