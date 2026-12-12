import { addDays, civilToIso, heatmap, isDone, isScheduled, today as todayIn } from '@vyron/core';
import { router } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useHabitLogs, useHabits } from '@/features/habits/api';
import { DaySheet } from '@/features/habits/DaySheet';
import { HabitCard } from '@/features/habits/HabitCard';
import { Heatmap } from '@/features/habits/Heatmap';
import { useProfile } from '@/features/profile/useProfile';
import { Button, Card, IconButton, ProgressBar, Screen, SkeletonCard, Text } from '@/ui/components';
import { colors, space } from '@/ui/tokens';

export default function HabitosScreen() {
  const tz = useProfile().data?.timezone ?? 'America/Sao_Paulo';
  const today = todayIn(tz);
  const todayIso = civilToIso(today);
  const from = addDays(today, -371);
  const habits = useHabits();
  const logs = useHabitLogs(civilToIso(from), todayIso);
  const [open, setOpen] = useState<{ habitId: string; date: string } | null>(null);

  const due = habits.data?.filter((h) => isScheduled(h, today)) ?? [];
  const doneToday = due.filter((h) => isDone(h, logs.data?.find((l) => l.habit_id === h.id && l.local_date === todayIso)?.value)).length;
  const openHabit = open ? habits.data?.find((h) => h.id === open.habitId) : undefined;

  return (
    <Screen title="Hábitos" right={<IconButton icon={Plus} label="Novo hábito" onPress={() => router.push('/habito/novo')} variant="primary" />}>
      {habits.isPending || logs.isPending ? <SkeletonCard /> : null}
      {habits.isError || logs.isError ? <Text tone="danger">Não foi possível carregar os hábitos.</Text> : null}

      {habits.data?.length === 0 ? (
        <Card>
          <Text tone="muted">Nenhum hábito ainda. Crie o primeiro: pode ser sim/não (ex.: ler) ou com meta (ex.: 8 copos de água).</Text>
          <Button label="Criar hábito" icon={Plus} onPress={() => router.push('/habito/novo')} />
        </Card>
      ) : null}

      {habits.data && logs.data && due.length > 0 ? (
        <View style={styles.summary}>
          <View style={styles.summaryText}>
            <Text variant="label">Hoje</Text>
            <Text variant="caption" tone={doneToday === due.length ? 'success' : 'muted'}>
              {doneToday === due.length ? 'Tudo feito' : `${doneToday} de ${due.length}`}
            </Text>
          </View>
          <ProgressBar value={doneToday / due.length} color={colors.success} label="Hábitos de hoje" />
        </View>
      ) : null}

      {habits.data && logs.data ? (
        <>
          {habits.data.map((h) => (
            <HabitCard
              key={h.id}
              habit={h}
              logs={logs.data.filter((l) => l.habit_id === h.id)}
              today={today}
              onOpenDay={(date) => setOpen({ habitId: h.id, date })}
            />
          ))}
          {habits.data.length > 0 ? (
            <Text variant="caption" tone="faint" style={{ textAlign: 'center' }}>
              Toque num dia para marcar · segure para abrir com nota
            </Text>
          ) : null}
        </>
      ) : null}

      {habits.data && logs.data && habits.data.length > 0 ? (
        <Card title="Último ano">
          <Heatmap values={heatmap(habits.data, logs.data, from, today)} today={today} />
        </Card>
      ) : null}

      {openHabit && open ? (
        <DaySheet
          habit={openHabit}
          date={open.date}
          log={logs.data?.find((l) => l.habit_id === open.habitId && l.local_date === open.date)}
          today={today}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  summary: { gap: space.sm },
  summaryText: { flexDirection: 'row', justifyContent: 'space-between' },
});
