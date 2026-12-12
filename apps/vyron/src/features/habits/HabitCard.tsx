import { type CivilDate, currentStreak, describeWeekdays, habitScore, recentDays, WEEKDAY_SHORT } from '@vyron/core';
import { router } from 'expo-router';
import { Flame } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { haptic } from '@/ui/haptics';
import { Text } from '@/ui/components';
import { colors, radius, space } from '@/ui/tokens';

import { type Habit, type HabitLogRow, useSetHabitValue } from './api';
import { DayCircle } from './DayCircle';
import { alpha, habitStyle } from './style';

/**
 * Cartão do hábito (estilo HabitNow): ícone e cor, últimos 7 dias em círculos, sequência e pontuação.
 * Tocar num dia marca/desmarca (quantidade: completa ou zera); segurar abre o dia com nota.
 */
export function HabitCard({ habit, logs, today, onOpenDay }: { habit: Habit; logs: HabitLogRow[]; today: CivilDate; onOpenDay: (date: string) => void }) {
  const set = useSetHabitValue();
  const { Icon, color } = habitStyle(habit);
  const days = recentDays(habit, logs, today, 7);
  const notes = new Set(logs.filter((l) => l.note).map((l) => l.local_date));
  const streak = currentStreak(habit, logs, today);
  const score = habitScore(habit, logs, today);

  function toggle(date: string, value: number, done: boolean) {
    haptic.tap();
    set.mutate({ habitId: habit.id, date, value: done ? 0 : habit.kind === 'boolean' ? 1 : Math.max(habit.target, value) });
  }

  return (
    <View style={styles.card}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Abrir ${habit.name}`} onPress={() => router.push(`/habito/${habit.id}`)} style={styles.head}>
        <View style={[styles.icon, { backgroundColor: alpha(color, 0.16) }]}>
          <Icon color={color} size={20} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text numberOfLines={2}>{habit.name}</Text>
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {habit.kind === 'quantity' ? `${habit.target} ${habit.unit} · ` : ''}
            {describeWeekdays(habit.weekdays)}
          </Text>
        </View>
        <View style={styles.stat} accessibilityLabel={`Sequência de ${streak} dias`}>
          <Flame color={streak > 0 ? colors.warning : colors.textFaint} size={15} />
          <Text variant="label">{streak}</Text>
        </View>
        <View style={[styles.score, { borderColor: alpha(color, 0.5) }]} accessibilityLabel={`Pontuação ${score} de 100`}>
          <Text variant="label" style={{ color }}>
            {score}
          </Text>
        </View>
      </Pressable>
      <View style={styles.week}>
        {days.map((d) => {
          const done = d.status === 'done';
          return (
            <View key={d.date} style={styles.day}>
              <Text variant="caption" tone={d.date === days[6]!.date ? 'default' : 'faint'} style={{ fontSize: 11 }}>
                {WEEKDAY_SHORT[d.weekday]}
              </Text>
              <DayCircle
                status={d.status}
                label={String(d.day)}
                color={color}
                hasNote={notes.has(d.date)}
                a11yDate={`${habit.name}, ${WEEKDAY_SHORT[d.weekday]} ${d.day}`}
                onPress={() => toggle(d.date, d.value, done)}
                onLongPress={() => onOpenDay(d.date)}
              />
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md, padding: space.lg, backgroundColor: colors.surface1, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  stat: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  score: { minWidth: 38, height: 30, paddingHorizontal: 6, borderRadius: 15, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  week: { flexDirection: 'row', justifyContent: 'space-between' },
  day: { alignItems: 'center', gap: 4, flex: 1 },
});
