import { civilFromIso, dayStatus, isDone, type CivilDate } from '@vyron/core';
import { Check, Minus, Plus, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { haptic } from '@/ui/haptics';
import { Button, Sheet, Text, TextField, useToast } from '@/ui/components';
import { colors, radius, space } from '@/ui/tokens';

import { type Habit, type HabitLogRow, useSetHabitNote, useSetHabitValue } from './api';
import { STATUS_LABEL } from './DayCircle';

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const WEEK = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ','));

export function dayTitle(iso: string) {
  const d = civilFromIso(iso);
  const w = new Date(Date.UTC(d.year, d.month - 1, d.day)).getUTCDay();
  return `${WEEK[w]}, ${d.day} de ${MONTHS[d.month - 1]}`;
}

/** Detalhe de um dia do hábito: marcar/desmarcar (ou ajustar a quantidade) e escrever uma nota. */
export function DaySheet({ habit, date, log, today, onClose }: { habit: Habit; date: string | null; log: HabitLogRow | undefined; today: CivilDate; onClose: () => void }) {
  const set = useSetHabitValue();
  const saveNote = useSetHabitNote();
  const toast = useToast();
  const [note, setNote] = useState('');
  const value = log?.value ?? 0;
  useEffect(() => setNote(log?.note ?? ''), [date, log?.note]);
  if (!date) return null;

  const status = dayStatus(habit, value, civilFromIso(date), today);
  const step = habit.target >= 20 ? Math.round(habit.target / 10) : 1;
  const setValue = (v: number) => {
    haptic.tap();
    set.mutate({ habitId: habit.id, date, value: Math.max(0, v) });
  };
  const noteChanged = note.trim() !== (log?.note ?? '');

  return (
    <Sheet visible={date !== null} title={dayTitle(date)} onClose={onClose}>
      <Text variant="caption" tone="muted">
        {habit.name} · {STATUS_LABEL[status]}
      </Text>
      {habit.kind === 'boolean' ? (
        <View style={styles.row}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: isDone(habit, value) }}
            onPress={() => setValue(1)}
            style={[styles.choice, isDone(habit, value) && { borderColor: colors.success, backgroundColor: 'rgba(61,214,140,0.12)' }]}
          >
            <Check color={colors.success} size={18} />
            <Text>Feito</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: !isDone(habit, value) }}
            onPress={() => setValue(0)}
            style={[styles.choice, !isDone(habit, value) && { borderColor: colors.danger, backgroundColor: 'rgba(242,107,107,0.1)' }]}
          >
            <X color={colors.danger} size={18} />
            <Text>Não feito</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.row}>
          <Pressable accessibilityRole="button" accessibilityLabel="Diminuir" disabled={value <= 0} onPress={() => setValue(value - step)} style={[styles.round, value <= 0 && { opacity: 0.35 }]}>
            <Minus color={colors.text} size={18} />
          </Pressable>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text variant="heading">
              {fmt(value)} / {fmt(habit.target)}
            </Text>
            <Text variant="caption" tone="muted">
              {habit.unit}
            </Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Aumentar" onPress={() => setValue(value + step)} style={[styles.round, { backgroundColor: colors.petrol }]}>
            <Plus color={colors.onPrimary} size={18} />
          </Pressable>
        </View>
      )}
      {habit.kind === 'quantity' && !isDone(habit, value) ? (
        <Button label={`Completar (${fmt(habit.target)})`} variant="secondary" onPress={() => setValue(habit.target)} />
      ) : null}
      <TextField label="Nota do dia" value={note} onChangeText={setNote} maxLength={500} multiline placeholder="Como foi? (opcional)" style={{ minHeight: 72, textAlignVertical: 'top' }} />
      <Button
        label="Salvar nota"
        disabled={!noteChanged}
        loading={saveNote.isPending}
        onPress={() =>
          saveNote.mutate(
            { habitId: habit.id, date, note, value },
            { onSuccess: () => toast.success(note.trim() ? 'Nota salva' : 'Nota apagada'), onError: () => toast.show('Não foi possível salvar a nota.') },
          )
        }
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  choice: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface2,
  },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' },
});
