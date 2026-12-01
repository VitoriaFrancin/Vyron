import { addDays, bestStreak, civilToIso, consistency, currentStreak, habitInputSchema, heatmap, today as todayIn } from '@vyron/core';
import { router, useLocalSearchParams } from 'expo-router';
import { Archive, ArrowLeft } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, StyleSheet, Switch, View } from 'react-native';

import { useArchiveHabit, useHabit, useHabitLogs, useSaveHabit } from '@/features/habits/api';
import { Heatmap } from '@/features/habits/Heatmap';
import { WeekdayPicker } from '@/features/habits/WeekdayPicker';
import { TimeField } from '@/features/planner/DateTimeFields';
import { syncReminder } from '@/features/planner/reminders';
import { useProfile } from '@/features/profile/useProfile';
import { BigNumber, Button, Card, Chip, Screen, Text, TextField } from '@/ui/components';
import { colors, space } from '@/ui/tokens';


export default function HabitoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'novo';
  const tz = useProfile().data?.timezone ?? 'America/Sao_Paulo';
  const today = todayIn(tz);
  const habit = useHabit(isNew ? null : id);
  const logs = useHabitLogs(civilToIso(addDays(today, -371)), civilToIso(today), isNew ? '__none__' : id);
  const save = useSaveHabit();
  const archive = useArchiveHabit();

  const [name, setName] = useState('');
  const [kind, setKind] = useState<'boolean' | 'quantity'>('boolean');
  const [target, setTarget] = useState('1');
  const [unit, setUnit] = useState('');
  const [everyDay, setEveryDay] = useState(true);
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [reminderOn, setReminderOn] = useState(false);
  const [reminderTime, setReminderTime] = useState<string | null>('08:00');
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    const h = habit.data;
    if (!h) return;
    setName(h.name);
    setKind(h.kind);
    setTarget(String(h.target).replace('.', ','));
    setUnit(h.unit ?? '');
    setEveryDay(!h.weekdays || h.weekdays.length === 7);
    if (h.weekdays) setDays(h.weekdays);
    setReminderOn(Boolean(h.reminder_time));
    if (h.reminder_time) setReminderTime(h.reminder_time.slice(0, 5));
  }, [habit.data]);

  const input = {
    name,
    kind,
    target: kind === 'boolean' ? 1 : Number(target.replace(',', '.')),
    unit: kind === 'quantity' ? unit : null,
    weekdays: everyDay ? null : days,
    reminder_time: reminderOn ? reminderTime : null,
  };
  const validation = habitInputSchema.safeParse(input);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/habitos'));

  if (!isNew && habit.isPending) {
    return (
      <Screen title="Hábito">
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }

  function onSave() {
    if (!validation.success) return;
    setNote(null);
    save.mutate(
      { id: isNew ? null : id, input: validation.data },
      {
        onSuccess: async (saved) => {
          try {
            const ok = await syncReminder(
              { kind: 'habit', id: saved.id },
              validation.data.reminder_time ? 0 : null,
              { time: validation.data.reminder_time ?? '00:00', weekdays: validation.data.weekdays ?? null, timezone: tz },
            );
            if (!ok) setNote('Hábito salvo, mas não há próximo horário para lembrar.');
          } catch {
            setNote('Hábito salvo, mas não foi possível agendar o lembrete.');
          }
          if (isNew) router.replace(`/habito/${saved.id}`);
          else setNote((n) => n ?? 'Salvo.');
        },
      },
    );
  }

  function onArchive() {
    const go = () => archive.mutate(id, { onSuccess: back });
    const msg = 'Arquivar este hábito? O histórico é mantido, mas ele some das listas.';
    if (Platform.OS === 'web') {
      if (window.confirm(msg)) go();
    } else {
      Alert.alert('Arquivar hábito', msg, [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Arquivar', style: 'destructive', onPress: go },
      ]);
    }
  }

  const h = habit.data;
  const stats =
    h && logs.data
      ? {
          streak: currentStreak(h, logs.data, today),
          best: bestStreak(h, logs.data, today),
          week: consistency(h, logs.data, addDays(today, -6), today, today),
          month: consistency(h, logs.data, addDays(today, -29), today, today),
        }
      : null;

  return (
    <Screen title={isNew ? 'Novo hábito' : 'Hábito'}>
      {stats && h ? (
        <Card title="Progresso">
          <View style={styles.stats}>
            <View style={styles.stat}>
              <BigNumber main={String(stats.streak)} unit="dias" size="title" />
              <Text variant="caption" tone="muted">sequência</Text>
            </View>
            <View style={styles.stat}>
              <BigNumber main={String(stats.best)} unit="dias" size="title" />
              <Text variant="caption" tone="muted">melhor</Text>
            </View>
            <View style={styles.stat}>
              <BigNumber main={stats.week.scheduled ? String(Math.round(stats.week.rate * 100)) : '—'} unit={stats.week.scheduled ? '%' : undefined} size="title" />
              <Text variant="caption" tone="muted">7 dias</Text>
            </View>
            <View style={styles.stat}>
              <BigNumber main={stats.month.scheduled ? String(Math.round(stats.month.rate * 100)) : '—'} unit={stats.month.scheduled ? '%' : undefined} size="title" />
              <Text variant="caption" tone="muted">30 dias</Text>
            </View>
          </View>
          <Heatmap values={heatmap([{ ...h, id: h.id }], (logs.data ?? []).map((l) => ({ ...l, habit_id: h.id })), addDays(today, -371), today)} today={today} />
        </Card>
      ) : null}

      <Card>
        <TextField label="Nome" value={name} onChangeText={setName} maxLength={80} placeholder="Ex.: Ler, Beber água" />
        <Text variant="label" tone="muted">Tipo</Text>
        <View style={styles.chips}>
          <Chip label="Sim / não" selected={kind === 'boolean'} onPress={() => setKind('boolean')} />
          <Chip label="Quantidade com meta" selected={kind === 'quantity'} onPress={() => setKind('quantity')} />
        </View>
        {kind === 'quantity' ? (
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <TextField label="Meta por dia" value={target} onChangeText={setTarget} keyboardType="decimal-pad" />
            </View>
            <View style={{ flex: 1 }}>
              <TextField label="Unidade" value={unit} onChangeText={setUnit} maxLength={20} placeholder="copos, páginas" />
            </View>
          </View>
        ) : null}
        <Text variant="label" tone="muted">Quando</Text>
        <View style={styles.chips}>
          <Chip label="Todos os dias" selected={everyDay} onPress={() => setEveryDay(true)} />
          <Chip label="Dias específicos" selected={!everyDay} onPress={() => setEveryDay(false)} />
        </View>
        {!everyDay ? <WeekdayPicker value={days} onChange={setDays} /> : null}
        <View style={styles.switchRow}>
          <Text style={{ flex: 1 }}>Lembrete</Text>
          <Switch
            value={reminderOn}
            onValueChange={setReminderOn}
            trackColor={{ true: colors.petrol, false: colors.surface3 }}
            thumbColor={reminderOn ? colors.accent : colors.textMuted}
            accessibilityLabel="Lembrete"
          />
        </View>
        {reminderOn ? <TimeField label="Horário do lembrete" value={reminderTime} onChange={setReminderTime} /> : null}
        {!validation.success && name ? <Text tone="danger">{validation.error.issues[0]?.message}</Text> : null}
        {save.isError ? <Text tone="danger">Não foi possível salvar.</Text> : null}
        {note ? <Text tone="muted">{note}</Text> : null}
        <Button label={isNew ? 'Criar hábito' : 'Salvar'} disabled={!validation.success} loading={save.isPending} onPress={onSave} />
      </Card>

      <Button label="Voltar" variant="secondary" icon={ArrowLeft} onPress={back} />
      {!isNew ? <Button label="Arquivar hábito" variant="danger" icon={Archive} loading={archive.isPending} onPress={onArchive} /> : null}
    </Screen>
  );
}


const styles = StyleSheet.create({
  stats: { flexDirection: 'row', justifyContent: 'space-between' },
  stat: { alignItems: 'center', gap: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  row: { flexDirection: 'row', gap: space.md },
  switchRow: { flexDirection: 'row', alignItems: 'center' },
});
