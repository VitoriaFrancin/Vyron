import {
  addDays,
  civilFromIso,
  civilToIso,
  type CivilDate,
  dayRange,
  formatLongDate,
  fromLocal,
  groupOpenTasks,
  isScheduled,
  weekday,
  today as todayIn,
  weekRange,
} from '@vyron/core';
import { TodayWorkoutCard } from '@/features/fitness/TodayWorkoutCard';
import { router, useLocalSearchParams } from 'expo-router';
import { CalendarDays, CalendarPlus, ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { type Task, useTasks } from '@/features/planner/api';
import { EventRow } from '@/features/planner/EventRow';
import { useOccurrences } from '@/features/planner/events';
import { useProjects } from '@/features/planner/projects';
import { QuickAdd } from '@/features/planner/QuickAdd';
import { TaskRow } from '@/features/planner/TaskRow';
import { useHabitLogs, useHabits, useRoutineLogs, useRoutines } from '@/features/habits/api';
import { HabitRow } from '@/features/habits/HabitRow';
import { RoutineCard } from '@/features/habits/RoutineCard';
import { useProfile } from '@/features/profile/useProfile';
import { Button, Card, Chip, Screen, Text, WeekStrip, type WeekDay } from '@/ui/components';
import { colors, radius, space } from '@/ui/tokens';

const WEEKDAY = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

type ProjectMap = Map<string, { name: string; color: string }>;

function Section({ title, tasks, today, childrenCount, projects }: { title: string; tasks: Task[]; today: CivilDate; childrenCount: Map<string, number>; projects: ProjectMap }) {
  if (tasks.length === 0) return null;
  return (
    <View style={styles.section}>
      <Text variant="overline" tone="muted">
        {title} · {tasks.length}
      </Text>
      {tasks.map((t) => (
        <TaskRow key={t.id} task={t} today={today} subtasks={childrenCount.get(t.id) ?? 0} project={t.project_id ? projects.get(t.project_id) : undefined} />
      ))}
    </View>
  );
}

export default function DiaScreen() {
  const tz = useProfile().data?.timezone ?? 'America/Sao_Paulo';
  const today = todayIn(tz);
  const todayIso = civilToIso(today);
  const params = useLocalSearchParams<{ date?: string }>();
  const [selected, setSelected] = useState(params.date ?? todayIso);
  useEffect(() => {
    if (params.date) setSelected(params.date);
  }, [params.date]);
  const tasks = useTasks();
  const selectedCivil = civilFromIso(selected);

  const week = weekRange(selectedCivil, tz);
  const occurrences = useOccurrences(dayRange(selectedCivil, tz));
  const habits = useHabits();
  const habitLogs = useHabitLogs(selected, selected);
  const routines = useRoutines();
  const routineLogs = useRoutineLogs(selected);
  const habitsToday = (habits.data ?? []).filter((h) => isScheduled(h, selectedCivil) && h.created_at.slice(0, 10) <= selected);
  const routinesToday = (routines.data ?? []).filter((r) => r.weekdays.includes(weekday(selectedCivil)));
  const valueOf = (id: string) => habitLogs.data?.find((l) => l.habit_id === id)?.value ?? 0;
  const projects = useProjects();
  const [projectFilter, setProjectFilter] = useState<string | null>(null);
  const projectMap: ProjectMap = useMemo(() => new Map((projects.data ?? []).map((p) => [p.id, p])), [projects.data]);
  const all = tasks.data ?? [];
  const roots = all.filter((t) => !t.parent_task_id && (projectFilter === null || t.project_id === projectFilter));
  const childrenCount = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of all) if (t.parent_task_id && t.status !== 'canceled') m.set(t.parent_task_id, (m.get(t.parent_task_id) ?? 0) + 1);
    return m;
  }, [all]);

  const days: WeekDay[] = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(week.start, i);
    const iso = civilToIso(d);
    return {
      key: iso,
      weekday: WEEKDAY[(i + 1) % 7]!,
      day: d.day,
      done: roots.some((t) => t.due_date === iso && (t.status === 'todo' || t.status === 'doing')),
    };
  });

  const groups = groupOpenTasks(roots, today);
  const isToday = selected === todayIso;
  const ofSelected = roots.filter((t) => t.due_date === selected && (t.status === 'todo' || t.status === 'doing'));
  const doneOfSelected = roots.filter(
    (t) => t.status === 'done' && (t.due_date === selected || (isToday && t.completed_at && civilToIso(todayIn(tz, new Date(t.completed_at))) === todayIso)),
  );

  return (
    <Screen
      title="Dia"
      subtitle={formatLongDate(fromLocal({ ...selectedCivil, hour: 12, minute: 0, second: 0 }, tz), tz)}
      right={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ver o mês"
          onPress={() => router.push({ pathname: '/agenda', params: { date: selected } })}
          style={styles.iconBtn}
        >
          <CalendarDays color={colors.textMuted} size={20} />
        </Pressable>
      }
    >
      <View style={styles.weekNav}>
        <Pressable accessibilityRole="button" accessibilityLabel="Semana anterior" hitSlop={8} onPress={() => setSelected(civilToIso(addDays(selectedCivil, -7)))}>
          <ChevronLeft color={colors.textMuted} size={22} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <WeekStrip days={days} selected={selected} onSelect={setSelected} />
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Próxima semana" hitSlop={8} onPress={() => setSelected(civilToIso(addDays(selectedCivil, 7)))}>
          <ChevronRight color={colors.textMuted} size={22} />
        </Pressable>
      </View>
      {!isToday ? (
        <Pressable onPress={() => setSelected(todayIso)} accessibilityRole="button" style={styles.todayLink}>
          <Text variant="label" tone="accent">
            Voltar para hoje
          </Text>
        </Pressable>
      ) : null}

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text variant="overline" tone="muted">
            Agenda{occurrences.data ? ` · ${occurrences.data.length}` : ''}
          </Text>
          <Button compact variant="ghost" icon={CalendarPlus} label="Evento" onPress={() => router.push({ pathname: '/evento/[id]', params: { id: 'novo', date: selected } })} />
        </View>
        {occurrences.isError ? <Text tone="danger">Não foi possível carregar a agenda.</Text> : null}
        {occurrences.data?.map((o) => <EventRow key={`${o.event.id}-${o.originalStart.toISOString()}`} occ={o} tz={tz} />)}
        {occurrences.data && occurrences.data.length === 0 ? (
          <Text variant="label" tone="faint">
            Nenhum compromisso.
          </Text>
        ) : null}
      </View>
      {isToday ? <TodayWorkoutCard compact /> : null}
      <QuickAdd dueDate={selected} placeholder={isToday ? 'Nova tarefa para hoje…' : 'Nova tarefa para este dia…'} />

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text variant="overline" tone="muted">
            Rotinas{routinesToday.length ? ` · ${routinesToday.length}` : ''}
          </Text>
          <Pressable accessibilityRole="link" onPress={() => router.push('/rotinas')}>
            <Text variant="caption" tone="accent">
              Gerenciar
            </Text>
          </Pressable>
        </View>
        {routinesToday.map((r) => (
          <RoutineCard key={r.id} routine={r} date={selected} doneItems={routineLogs.data ?? new Set()} />
        ))}
        {routines.data && routinesToday.length === 0 ? (
          <Text variant="label" tone="faint">
            {routines.data.length ? 'Nenhuma rotina neste dia da semana.' : 'Nenhuma rotina criada.'}
          </Text>
        ) : null}
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text variant="overline" tone="muted">
            Hábitos{habitsToday.length ? ` · ${habitsToday.filter((h) => valueOf(h.id) >= h.target).length}/${habitsToday.length}` : ''}
          </Text>
          <Pressable accessibilityRole="link" onPress={() => router.push('/habitos')}>
            <Text variant="caption" tone="accent">
              Gerenciar
            </Text>
          </Pressable>
        </View>
        {selected > todayIso ? (
          <Text variant="label" tone="faint">
            Hábitos são marcados no próprio dia.
          </Text>
        ) : (
          habitsToday.map((h) => <HabitRow key={h.id} habit={h} date={selected} value={valueOf(h.id)} />)
        )}
        {habits.data && habitsToday.length === 0 ? (
          <Text variant="label" tone="faint">
            {habits.data.length ? 'Nenhum hábito programado para este dia.' : 'Nenhum hábito criado.'}
          </Text>
        ) : null}
      </View>

      {projects.data && projects.data.length > 0 ? (
        <View style={styles.filters}>
          <Chip label="Todos" selected={projectFilter === null} onPress={() => setProjectFilter(null)} />
          {projects.data.map((p) => (
            <Chip key={p.id} label={p.name} selected={projectFilter === p.id} onPress={() => setProjectFilter(projectFilter === p.id ? null : p.id)} />
          ))}
        </View>
      ) : null}

      {tasks.isPending ? <ActivityIndicator color={colors.accent} /> : null}
      {tasks.isError ? (
        <Card title="Erro">
          <Text tone="danger">Não foi possível carregar as tarefas. Verifique a conexão.</Text>
        </Card>
      ) : null}

      {tasks.data ? (
        isToday ? (
          <>
            <Section title="Atrasadas" tasks={groups.overdue} today={today} childrenCount={childrenCount} projects={projectMap} />
            <Section title="Hoje" tasks={groups.today} today={today} childrenCount={childrenCount} projects={projectMap} />
            <Section title="Sem data" tasks={groups.someday} today={today} childrenCount={childrenCount} projects={projectMap} />
            <Section title="Concluídas hoje" tasks={doneOfSelected} today={today} childrenCount={childrenCount} projects={projectMap} />
            {groups.overdue.length + groups.today.length + groups.someday.length + doneOfSelected.length === 0 ? (
              <Text tone="muted" style={styles.empty}>
                Nada para hoje. Adicione uma tarefa acima ou peça ao Vyron.
              </Text>
            ) : null}
          </>
        ) : (
          <>
            <Section title="Tarefas do dia" tasks={ofSelected} today={today} childrenCount={childrenCount} projects={projectMap} />
            <Section title="Concluídas" tasks={doneOfSelected} today={today} childrenCount={childrenCount} projects={projectMap} />
            {ofSelected.length + doneOfSelected.length === 0 ? (
              <Text tone="muted" style={styles.empty}>
                Nenhuma tarefa neste dia.
              </Text>
            ) : null}
          </>
        )
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.sm },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  weekNav: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  todayLink: { alignSelf: 'center', paddingVertical: space.xs },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: { textAlign: 'center', paddingVertical: space.xl },
});
