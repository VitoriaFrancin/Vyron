import { templateInputSchema } from '@vyron/core';
import { router, useLocalSearchParams } from 'expo-router';
import { Archive, ArrowDown, ArrowLeft, ArrowUp, Check, Plus, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Switch, View } from 'react-native';
import { TextInput } from '@/ui/components/TextInput';

import { type Exercise, type TemplateDraft, useArchiveTemplate, useExercises, useSaveTemplate, useTemplate } from '@/features/fitness/api';
import { ExercisePicker } from '@/features/fitness/ExercisePicker';
import { WeekdayPicker } from '@/features/habits/WeekdayPicker';
import { TimeField } from '@/features/planner/DateTimeFields';
import { syncReminder } from '@/features/planner/reminders';
import { useProfile } from '@/features/profile/useProfile';
import { confirmAction } from '@/lib/confirm';
import { Button, Card, Screen, Text, TextField } from '@/ui/components';
import { colors, fonts, fontSize, radius, space } from '@/ui/tokens';

type Item = TemplateDraft['exercises'][number];

export default function FichaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'nova';
  const tz = useProfile().data?.timezone ?? 'America/Sao_Paulo';
  const tpl = useTemplate(isNew ? null : id);
  const exercises = useExercises();
  const save = useSaveTemplate();
  const archive = useArchiveTemplate();

  const [name, setName] = useState('');
  const [items, setItems] = useState<Item[]>([]);
  const [scheduled, setScheduled] = useState(false);
  const [days, setDays] = useState<number[]>([1, 3, 5]);
  const [remind, setRemind] = useState(false);
  const [time, setTime] = useState<string | null>('07:00');
  const [picking, setPicking] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    const t = tpl.data;
    if (!t) return;
    setName(t.name);
    setItems(t.workout_template_exercises.map(({ id: _i, position: _p, ...rest }) => rest));
    setScheduled(Boolean(t.weekdays?.length));
    if (t.weekdays?.length) setDays(t.weekdays);
    setRemind(Boolean(t.reminder_time));
    if (t.reminder_time) setTime(t.reminder_time);
  }, [tpl.data]);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/treinos'));
  if (!isNew && tpl.isPending) {
    return (
      <Screen title="Ficha">
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }

  const exName = (eid: string) => exercises.data?.find((e) => e.id === eid);
  const parsed = templateInputSchema.safeParse({
    name,
    weekdays: scheduled ? days : null,
    reminder_time: scheduled && remind ? time : null,
  });
  const valid = parsed.success && items.length > 0 && (!scheduled || days.length > 0);

  function add(e: Exercise) {
    setItems((xs) => [
      ...xs,
      e.kind === 'cardio'
        ? { exercise_id: e.id, target_sets: null, target_reps: null, target_minutes: 30, target_km: null }
        : { exercise_id: e.id, target_sets: 3, target_reps: '10', target_minutes: null, target_km: null },
    ]);
    setPicking(false);
  }
  const update = (i: number, patch: Partial<Item>) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i: number, d: -1 | 1) =>
    setItems((xs) => {
      const j = i + d;
      if (j < 0 || j >= xs.length) return xs;
      const c = [...xs];
      [c[i], c[j]] = [c[j]!, c[i]!];
      return c;
    });

  function onSave() {
    if (!parsed.success || !valid) return;
    setNote(null);
    save.mutate(
      { id: isNew ? null : id, draft: { ...parsed.data, exercises: items } },
      {
        onSuccess: async (savedId) => {
          try {
            const ok = await syncReminder(
              { kind: 'workout', id: savedId },
              parsed.data.reminder_time ? 0 : null,
              { time: parsed.data.reminder_time ?? '00:00', weekdays: parsed.data.weekdays, timezone: tz },
            );
            if (!ok) setNote('Ficha salva, mas não há próximo horário para lembrar.');
          } catch {
            setNote('Ficha salva, mas não foi possível agendar o lembrete.');
          }
          if (isNew) router.replace(`/ficha/${savedId}`);
          else setNote((n) => n ?? 'Salvo.');
        },
      },
    );
  }

  return (
    <Screen title={isNew ? 'Nova ficha' : 'Ficha'}>
      <Card>
        <TextField label="Nome" value={name} onChangeText={setName} maxLength={40} placeholder="Ex.: A — Peito e tríceps" />
      </Card>

      <Card title={`Exercícios (${items.length})`}>
        {items.length === 0 ? <Text tone="muted">Adicione os exercícios na ordem em que faz.</Text> : null}
        {items.map((it, i) => {
          const e = exName(it.exercise_id);
          const cardio = e?.kind === 'cardio';
          return (
            <View key={`${it.exercise_id}-${i}`} style={styles.item}>
              <View style={styles.itemHead}>
                <Text style={{ flex: 1 }}>
                  {i + 1}. {e?.name ?? 'Exercício'}
                </Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Subir" onPress={() => move(i, -1)} hitSlop={8}>
                  <ArrowUp color={i === 0 ? colors.textFaint : colors.textMuted} size={16} />
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel="Descer" onPress={() => move(i, 1)} hitSlop={8}>
                  <ArrowDown color={i === items.length - 1 ? colors.textFaint : colors.textMuted} size={16} />
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={`Remover ${e?.name ?? ''}`} onPress={() => setItems((xs) => xs.filter((_, j) => j !== i))} hitSlop={8}>
                  <X color={colors.textMuted} size={16} />
                </Pressable>
              </View>
              {cardio ? (
                <View style={styles.targets}>
                  <Small label="min" value={it.target_minutes} onChange={(v) => update(i, { target_minutes: v })} />
                  <Small label="km" value={it.target_km} decimal onChange={(v) => update(i, { target_km: v })} />
                </View>
              ) : (
                <View style={styles.targets}>
                  <Small label="séries" value={it.target_sets} onChange={(v) => update(i, { target_sets: v })} />
                  <Text tone="faint">×</Text>
                  <View style={styles.small}>
                    <TextInput
                      accessibilityLabel="Repetições"
                      value={it.target_reps ?? ''}
                      onChangeText={(v) => update(i, { target_reps: v.replace(/[^\d-]/g, '').slice(0, 10) || null })}
                      placeholder="8-12"
                      placeholderTextColor={colors.textFaint}
                      keyboardType="numbers-and-punctuation"
                      style={styles.smallInput}
                    />
                    <Text variant="caption" tone="faint">
                      reps
                    </Text>
                  </View>
                </View>
              )}
            </View>
          );
        })}
        {picking ? <ExercisePicker onPick={add} onClose={() => setPicking(false)} /> : <Button label="Adicionar exercício" variant="secondary" icon={Plus} onPress={() => setPicking(true)} />}
      </Card>

      <Card title="Agenda">
        <View style={styles.between}>
          <Text style={{ flex: 1 }}>Dias fixos na semana</Text>
          <Switch value={scheduled} onValueChange={setScheduled} trackColor={{ true: colors.primary }} />
        </View>
        {scheduled ? (
          <>
            <WeekdayPicker value={days} onChange={setDays} />
            <View style={styles.between}>
              <Text style={{ flex: 1 }}>Lembrete</Text>
              <Switch value={remind} onValueChange={setRemind} trackColor={{ true: colors.primary }} />
            </View>
            {remind ? <TimeField label="Horário" value={time} onChange={setTime} /> : null}
            <Text variant="caption" tone="faint">
              Aparece em Início e no Dia nesses dias. Se já treinou essa ficha no dia, o lembrete não toca.
            </Text>
          </>
        ) : null}
      </Card>

      {save.isError ? <Text tone="danger">Não foi possível salvar.</Text> : null}
      {note ? <Text tone="success">{note}</Text> : null}
      <Button label="Salvar ficha" icon={Check} disabled={!valid} loading={save.isPending} onPress={onSave} />
      {!isNew ? (
        <Button
          label="Arquivar ficha"
          variant="danger"
          icon={Archive}
          onPress={() => confirmAction('Arquivar ficha', 'Some da lista e da agenda. Os treinos já feitos continuam no histórico.', 'Arquivar', () => archive.mutate(id, { onSuccess: back }))}
        />
      ) : null}
      <Button label="Voltar" variant="secondary" icon={ArrowLeft} onPress={back} />
    </Screen>
  );
}

function Small({ label, value, onChange, decimal = false }: { label: string; value: number | null; onChange: (v: number | null) => void; decimal?: boolean }) {
  const [text, setText] = useState(value === null ? '' : String(value).replace('.', ','));
  return (
    <View style={styles.small}>
      <TextInput
        accessibilityLabel={label}
        value={text}
        onChangeText={(t) => {
          setText(t);
          const v = Number(t.replace(',', '.'));
          onChange(t.trim() && Number.isFinite(v) && v > 0 ? (decimal ? v : Math.round(v)) : null);
        }}
        keyboardType="decimal-pad"
        style={styles.smallInput}
      />
      <Text variant="caption" tone="faint">
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  item: { gap: space.sm, paddingVertical: space.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  itemHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  targets: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  small: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  smallInput: {
    width: 64,
    textAlign: 'center',
    backgroundColor: colors.surface2,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    fontFamily: fonts.regular,
    fontSize: fontSize.md,
    paddingVertical: 6,
  },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
});
