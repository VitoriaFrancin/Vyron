import { isDone } from '@vyron/core';
import { router } from 'expo-router';
import { Check, Minus, Plus } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/ui/components';
import { colors, radius, space } from '@/ui/tokens';

import { type Habit, useSetHabitValue } from './api';

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ','));

/** Hábito no dia: círculo (sim/não) ou contador −/+ com barra (quantidade). */
export function HabitRow({ habit, date, value, streak }: { habit: Habit; date: string; value: number; streak?: number }) {
  const set = useSetHabitValue();
  const done = isDone(habit, value);
  const step = habit.target >= 20 ? Math.round(habit.target / 10) : 1;

  return (
    <View style={[styles.row, done && styles.done]}>
      {habit.kind === 'boolean' ? (
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: done }}
          accessibilityLabel={`${habit.name}: ${done ? 'feito' : 'não feito'}`}
          hitSlop={10}
          onPress={() => set.mutate({ habitId: habit.id, date, value: done ? 0 : 1 })}
          style={[styles.check, done && styles.checkOn]}
        >
          {done ? <Check color={colors.bg} size={14} strokeWidth={3} /> : null}
        </Pressable>
      ) : null}
      <Pressable style={styles.body} onPress={() => router.push(`/habito/${habit.id}`)} accessibilityRole="button">
        <Text numberOfLines={1}>{habit.name}</Text>
        {habit.kind === 'quantity' ? (
          <>
            <Text variant="caption" tone={done ? 'success' : 'muted'}>
              {fmt(value)} / {fmt(habit.target)} {habit.unit}
            </Text>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${Math.min(100, (value / habit.target) * 100)}%` }]} />
            </View>
          </>
        ) : streak ? (
          <Text variant="caption" tone="muted">
            {streak} {streak === 1 ? 'dia' : 'dias'} seguidos
          </Text>
        ) : null}
      </Pressable>
      {habit.kind === 'quantity' ? (
        <View style={styles.counter}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Diminuir ${habit.name}`}
            disabled={value <= 0}
            onPress={() => set.mutate({ habitId: habit.id, date, value: Math.max(0, value - step) })}
            style={[styles.round, value <= 0 && { opacity: 0.35 }]}
          >
            <Minus color={colors.text} size={16} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Aumentar ${habit.name}`}
            onPress={() => set.mutate({ habitId: habit.id, date, value: value + step })}
            style={[styles.round, styles.plus]}
          >
            <Plus color={colors.onPrimary} size={16} />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
    backgroundColor: colors.surface1,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  done: { borderColor: 'rgba(61,214,140,0.35)' },
  check: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderColor: colors.success, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: colors.success },
  body: { flex: 1, gap: 4 },
  track: { height: 4, borderRadius: 2, backgroundColor: colors.surface3, overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2, backgroundColor: colors.success },
  counter: { flexDirection: 'row', gap: space.sm },
  round: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' },
  plus: { backgroundColor: colors.petrol },
});
