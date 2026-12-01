import { addDays, civilToIso, consistency, currentStreak, describeWeekdays, heatmap, today as todayIn } from '@vyron/core';
import { router } from 'expo-router';
import { ArrowLeft, Flame, Plus } from 'lucide-react-native';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { useHabitLogs, useHabits } from '@/features/habits/api';
import { Heatmap } from '@/features/habits/Heatmap';
import { useProfile } from '@/features/profile/useProfile';
import { Button, Card, Screen, Text } from '@/ui/components';
import { colors, radius, space } from '@/ui/tokens';

export default function HabitosScreen() {
  const tz = useProfile().data?.timezone ?? 'America/Sao_Paulo';
  const today = todayIn(tz);
  const from = addDays(today, -371);
  const habits = useHabits();
  const logs = useHabitLogs(civilToIso(from), civilToIso(today));
  const monthStart = { ...today, day: 1 };

  return (
    <Screen
      title="Hábitos"
      right={
        <Pressable accessibilityRole="button" accessibilityLabel="Novo hábito" onPress={() => router.push('/habito/novo')} style={styles.add}>
          <Plus color={colors.text} size={20} />
        </Pressable>
      }
    >
      {habits.isPending || logs.isPending ? <ActivityIndicator color={colors.accent} /> : null}
      {habits.isError || logs.isError ? <Text tone="danger">Não foi possível carregar os hábitos.</Text> : null}

      {habits.data && logs.data && habits.data.length > 0 ? (
        <Card title="Último ano">
          <Heatmap values={heatmap(habits.data, logs.data, from, today)} today={today} />
        </Card>
      ) : null}

      {habits.data?.length === 0 ? (
        <Card>
          <Text tone="muted">Nenhum hábito ainda. Crie o primeiro: pode ser sim/não (ex.: ler) ou com meta (ex.: 8 copos de água).</Text>
          <Button label="Criar hábito" icon={Plus} onPress={() => router.push('/habito/novo')} />
        </Card>
      ) : null}

      {habits.data && logs.data
        ? habits.data.map((h) => {
            const mine = logs.data.filter((l) => l.habit_id === h.id);
            const streak = currentStreak(h, mine, today);
            const month = consistency(h, mine, monthStart, today, today);
            return (
              <Pressable key={h.id} accessibilityRole="button" onPress={() => router.push(`/habito/${h.id}`)} style={styles.row}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text>{h.name}</Text>
                  <Text variant="caption" tone="muted">
                    {h.kind === 'quantity' ? `${h.target} ${h.unit} · ` : ''}
                    {describeWeekdays(h.weekdays)}
                  </Text>
                </View>
                <View style={styles.stat}>
                  <Flame color={streak > 0 ? colors.warning : colors.textFaint} size={16} />
                  <Text variant="label">{streak}</Text>
                </View>
                <View style={styles.stat}>
                  <Text variant="label" tone={month.rate >= 0.8 ? 'success' : 'default'}>
                    {month.scheduled ? `${Math.round(month.rate * 100)}%` : '—'}
                  </Text>
                  <Text variant="caption" tone="faint">
                    mês
                  </Text>
                </View>
              </Pressable>
            );
          })
        : null}

      <Button label="Voltar" variant="secondary" icon={ArrowLeft} onPress={() => (router.canGoBack() ? router.back() : router.replace('/dia'))} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  add: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.petrol, alignItems: 'center', justifyContent: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    padding: space.lg,
    backgroundColor: colors.surface1,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  stat: { alignItems: 'center', minWidth: 40, gap: 2 },
});
