import { civilToIso, dayProgress, dayRange, formatLongDate, greetingFor, groupOpenTasks, isDone, isScheduled, today as todayIn } from '@vyron/core';
import { Link, router } from 'expo-router';
import { ChevronRight, CircleUserRound, Sparkles } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { useDailySummary } from '@/features/assistant/summary';
import { TodayWorkoutCard } from '@/features/fitness/TodayWorkoutCard';
import { NutritionCard } from '@/features/nutrition/NutritionCard';
import { useHabitLogs, useHabits } from '@/features/habits/api';
import { useTasks } from '@/features/planner/api';
import { EventRow } from '@/features/planner/EventRow';
import { useOccurrences } from '@/features/planner/events';
import { TaskRow } from '@/features/planner/TaskRow';
import { useProfile } from '@/features/profile/useProfile';
import { Card, Dial, Orb, Screen, Text } from '@/ui/components';
import { colors, radius, space } from '@/ui/tokens';

export default function HomeScreen() {
  const profile = useProfile();
  const now = new Date();
  const tz = profile.data?.timezone ?? 'America/Sao_Paulo';
  const name = profile.data?.display_name;
  const today = todayIn(tz, now);
  const todayIso = civilToIso(today);

  const tasks = useTasks();
  const occurrences = useOccurrences(dayRange(today, tz));
  const habits = useHabits();
  const habitLogs = useHabitLogs(todayIso, todayIso);
  const summary = useDailySummary(todayIso);

  const roots = (tasks.data ?? []).filter((t) => !t.parent_task_id);
  const groups = groupOpenTasks(roots, today);
  const doneToday = roots.filter((t) => t.status === 'done' && t.due_date === todayIso).length;
  const habitsDue = (habits.data ?? []).filter((h) => isScheduled(h, today) && h.created_at.slice(0, 10) <= todayIso);
  const habitsDone = habitsDue.filter((h) => isDone(h, habitLogs.data?.find((l) => l.habit_id === h.id)?.value)).length;
  const progress = dayProgress({ habitsDue: habitsDue.length, habitsDone, tasksDue: groups.today.length + doneToday, tasksDone: doneToday });
  const upcoming = (occurrences.data ?? []).filter((o) => o.event.all_day || o.end > now);
  const priority = [...groups.overdue, ...groups.today].slice(0, 5);

  return (
    <Screen
      subtitle={formatLongDate(now, tz)}
      title={`${greetingFor(now, tz)}${name ? `, ${name}` : ''}`}
      right={
        <Link href="/perfil" asChild>
          <Pressable accessibilityRole="button" accessibilityLabel="Abrir perfil" hitSlop={12} style={styles.avatar}>
            <CircleUserRound color={colors.textMuted} size={22} />
          </Pressable>
        </Link>
      }
    >
      {profile.isError ? (
        <Card title="Erro">
          <Text tone="danger">Não foi possível carregar seus dados. Verifique a conexão.</Text>
        </Card>
      ) : null}

      {/* Hoje em um cartão: progresso do dia + resumo do Vyron + acesso direto ao assistente */}
      <Card highlight>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Progresso do dia: ${progress.done} de ${progress.total}. Abrir o Dia`}
          onPress={() => router.navigate('/dia')}
          style={styles.hero}
        >
          <Dial progress={progress.ratio} size={104}>
            {progress.total ? (
              <Text variant="title">
                {progress.done}/{progress.total}
              </Text>
            ) : (
              <Text variant="caption" tone="muted">
                livre
              </Text>
            )}
          </Dial>
          <View style={{ flex: 1, gap: 4 }}>
            <Text variant="overline" tone="muted">
              Hoje
            </Text>
            <Text variant="heading">
              {progress.total ? `${progress.total - progress.done} ${progress.total - progress.done === 1 ? 'item' : 'itens'} para fazer` : 'Nada programado'}
            </Text>
            <Text variant="caption" tone="muted">
              hábitos e tarefas do dia
            </Text>
          </View>
        </Pressable>
        {summary.isPending || summary.isError || summary.data?.content ? (
          <>
            <View style={styles.divider} />
            <View style={styles.summaryRow}>
              <Orb size={28} still active={summary.isPending} />
              <Text style={{ flex: 1 }} tone={summary.isError ? 'muted' : 'default'}>
                {summary.isPending ? 'Preparando o resumo do seu dia…' : summary.isError ? 'Não consegui preparar o resumo agora.' : summary.data?.content}
              </Text>
            </View>
          </>
        ) : null}
        <Pressable accessibilityRole="button" onPress={() => router.navigate('/vyron')} style={styles.ask}>
          <Sparkles color={colors.accent} size={16} />
          <Text variant="label" tone="muted" style={{ flex: 1 }}>
            Perguntar ou registrar algo…
          </Text>
          <ChevronRight color={colors.textFaint} size={16} />
        </Pressable>
      </Card>

      <TodayWorkoutCard />
      <NutritionCard />

      {profile.data && !name ? (
        <Card title="Primeiro passo">
          <Text>Como o Vyron deve te chamar?</Text>
          <Link href="/perfil" style={styles.link}>
            <Text variant="label" tone="accent">
              Definir nome no perfil →
            </Text>
          </Link>
        </Card>
      ) : null}

      <View style={styles.section}>
        <SectionHeader title={`Agenda de hoje${upcoming.length ? ` · ${upcoming.length}` : ''}`} />
        {occurrences.isError ? <Text tone="danger">Não foi possível carregar a agenda.</Text> : null}
        {upcoming.slice(0, 4).map((o) => (
          <EventRow key={`${o.event.id}-${o.originalStart.toISOString()}`} occ={o} tz={tz} />
        ))}
        {occurrences.data && upcoming.length === 0 ? (
          <Text variant="label" tone="faint">
            {occurrences.data.length ? 'Os compromissos de hoje já passaram.' : 'Nenhum compromisso hoje.'}
          </Text>
        ) : null}
      </View>

      <View style={styles.section}>
        <SectionHeader title={`Tarefas prioritárias${priority.length ? ` · ${groups.overdue.length + groups.today.length}` : ''}`} />
        {tasks.isError ? <Text tone="danger">Não foi possível carregar as tarefas.</Text> : null}
        {priority.map((t) => (
          <TaskRow key={t.id} task={t} today={today} />
        ))}
        {tasks.data && priority.length === 0 ? (
          <Text variant="label" tone="faint">
            Nenhuma tarefa para hoje nem atrasada.
          </Text>
        ) : null}
      </View>
    </Screen>
  );
}

function SectionHeader({ title }: { title: string }) {
  return (
    <Pressable accessibilityRole="link" onPress={() => router.navigate('/dia')} style={styles.sectionHeader}>
      <Text variant="overline" tone="muted">
        {title}
      </Text>
      <ChevronRight color={colors.textMuted} size={16} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  avatar: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hero: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  divider: { height: 1, backgroundColor: colors.border },
  summaryRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  ask: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 48,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
  },
  link: { paddingVertical: 4 },
  section: { gap: space.sm },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
