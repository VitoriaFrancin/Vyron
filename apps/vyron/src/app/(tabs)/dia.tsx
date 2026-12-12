import {
  addDays,
  civilFromIso,
  civilToIso,
  type CivilDate,
  dayProgress,
  dayRange,
  doseSlots,
  formatLongDate,
  fromLocal,
  groupOpenTasks,
  isDone,
  isScheduled,
  today as todayIn,
  toLocal,
  weekday,
  weekRange,
} from '@vyron/core';
import { router, useLocalSearchParams } from 'expo-router';
import { CalendarDays, CalendarPlus, ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useSessions } from '@/features/fitness/api';
import { useWorkoutPlan } from '@/features/fitness/useWorkoutPlan';
import { useHabitLogs, useHabits, useRoutineLogs, useRoutines } from '@/features/habits/api';
import { HabitRow } from '@/features/habits/HabitRow';
import { RoutineCard } from '@/features/habits/RoutineCard';
import { sameInstant, useDoses, useHealthConsent, useMedications } from '@/features/health/api';
import { type Task, useSetTaskStatus, useTasks } from '@/features/planner/api';
import { useOccurrences } from '@/features/planner/events';
import { useProjects } from '@/features/planner/projects';
import { QuickAdd } from '@/features/planner/QuickAdd';
import { Timeline, type TimelineItem } from '@/features/planner/Timeline';
import { TaskRow } from '@/features/planner/TaskRow';
import { useProfile } from '@/features/profile/useProfile';
import { Button, Card, Chip, IconButton, ProgressBar, Screen, SkeletonCard, Text, WeekStrip, type WeekDay } from '@/ui/components';
import { colors, space } from '@/ui/tokens';

const WEEKDAY = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
type ProjectMap = Map<string, { name: string; color: string }>;
const hhmm = (d: Date, tz: string) => {
  const l = toLocal(d, tz);
  return `${String(l.hour).padStart(2, '0')}:${String(l.minute).padStart(2, '0')}`;
};

function TaskSection({ title, tasks, today, childrenCount, projects, tone }: {
  title: string;
  tasks: Task[];
  today: CivilDate;
  childrenCount: Map<string, number>;
  projects: ProjectMap;
  tone?: 'danger';
}) {
  if (tasks.length === 0) return null;
  return (
    <View style={styles.section}>
      <Text variant="overline" tone={tone ?? 'muted'}>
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
  const selectedCivil = civilFromIso(selected);
  const isToday = selected === todayIso;
  const range = dayRange(selectedCivil, tz);
  const week = weekRange(selectedCivil, tz);

  const tasks = useTasks();
  const setStatus = useSetTaskStatus();
  const occurrences = useOccurrences(range);
  const weekOcc = useOccurrences({ from: week.from, to: week.to });
  const habits = useHabits();
  const habitLogs = useHabitLogs(selected, selected);
  const routines = useRoutines();
  const routineLogs = useRoutineLogs(selected);
  const projects = useProjects();
  const consent = useHealthConsent();
  const meds = useMedications();
  const doses = useDoses(range.from.toISOString(), range.to.toISOString());
  const workoutPlan = useWorkoutPlan();
  const sessions = useSessions(selected);
  const [projectFilter, setProjectFilter] = useState<string | null>(null);
  const [showSomeday, setShowSomeday] = useState(false);

  const projectMap: ProjectMap = useMemo(() => new Map((projects.data ?? []).map((p) => [p.id, p])), [projects.data]);
  const all = tasks.data ?? [];
  const roots = all.filter((t) => !t.parent_task_id && (projectFilter === null || t.project_id === projectFilter));
  const childrenCount = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of all) if (t.parent_task_id && t.status !== 'canceled') m.set(t.parent_task_id, (m.get(t.parent_task_id) ?? 0) + 1);
    return m;
  }, [all]);

  const habitsToday = (habits.data ?? []).filter((h) => isScheduled(h, selectedCivil) && h.created_at.slice(0, 10) <= selected);
  const routinesToday = (routines.data ?? []).filter((r) => r.weekdays.includes(weekday(selectedCivil)));
  const valueOf = (id: string) => habitLogs.data?.find((l) => l.habit_id === id)?.value ?? 0;

  const days: WeekDay[] = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(week.start, i);
    const iso = civilToIso(d);
    return {
      key: iso,
      weekday: WEEKDAY[(i + 1) % 7]!,
      day: d.day,
      done:
        roots.some((t) => t.due_date === iso && (t.status === 'todo' || t.status === 'doing')) ||
        (weekOcc.data ?? []).some((o) => civilToIso(todayIn(tz, o.start)) === iso),
    };
  });

  // Tarefas: as com hora vão para a linha do tempo; as sem hora ficam na lista.
  const groups = groupOpenTasks(roots, today);
  const ofSelected = roots.filter((t) => t.due_date === selected);
  const openOfSelected = ofSelected.filter((t) => t.status === 'todo' || t.status === 'doing');
  const doneOfSelected = roots.filter(
    (t) => t.status === 'done' && (t.due_date === selected || (isToday && t.completed_at && civilToIso(todayIn(tz, new Date(t.completed_at))) === todayIso)),
  );
  const timedTasks = ofSelected.filter((t) => t.due_time && t.status !== 'canceled');
  const untimedOpen = (isToday ? groups.today : openOfSelected).filter((t) => !t.due_time);

  const timeline: TimelineItem[] = [
    ...(occurrences.data ?? []).map((o) => ({
      key: `e${o.event.id}${o.originalStart.toISOString()}`,
      time: o.event.all_day ? null : hhmm(o.start, tz),
      endTime: o.event.all_day ? null : hhmm(o.end, tz),
      kind: 'event' as const,
      title: o.event.title,
      subtitle: o.event.all_day ? 'Dia inteiro' : `até ${hhmm(o.end, tz)}${o.event.location ? ` · ${o.event.location}` : ''}`,
      href: `/evento/${o.event.id}?occ=${encodeURIComponent(o.originalStart.toISOString())}`,
    })),
    ...timedTasks.map((t) => ({
      key: `t${t.id}`,
      time: t.due_time!.slice(0, 5),
      kind: 'task' as const,
      title: t.title,
      subtitle: t.project_id ? projectMap.get(t.project_id)?.name : 'tarefa',
      done: t.status === 'done',
      href: `/tarefa/${t.id}`,
      onToggle: () => setStatus.mutate({ id: t.id, status: t.status === 'done' ? 'todo' : 'done' }),
    })),
    ...routinesToday
      .filter((r) => r.start_time)
      .map((r) => {
        const total = r.routine_items.length;
        const done = r.routine_items.filter((i) => routineLogs.data?.has(i.id)).length;
        return {
          key: `r${r.id}`,
          time: r.start_time!.slice(0, 5),
          kind: 'routine' as const,
          title: `Rotina: ${r.name}`,
          subtitle: `${done}/${total} passos`,
          done: total > 0 && done === total,
          href: `/rotina/${r.id}`,
        };
      }),
    ...(consent.data
      ? (meds.data ?? []).flatMap((m) =>
          doseSlots(m, range.from, new Date(range.to.getTime() - 1), tz).map((s) => {
            const st = doses.data?.find((d) => d.medication_id === m.id && sameInstant(d.scheduled_at, s.scheduledAt.toISOString()))?.status;
            return {
              key: `d${m.id}${s.time}`,
              time: s.time,
              kind: 'dose' as const,
              title: m.name,
              subtitle: `${m.dose}${st === 'taken' ? ' · tomada' : st === 'skipped' ? ' · pulada' : ''}`,
              done: st === 'taken' || st === 'skipped',
              href: '/saude',
            };
          }),
        )
      : []),
    ...workoutPlan.forDate(selected).map((w) => ({
      key: `w${w.id}`,
      time: w.reminder_time,
      kind: 'workout' as const,
      title: `Treino: ${w.name}`,
      subtitle: `${w.workout_template_exercises.length} exercícios`,
      done: (sessions.data ?? []).some((s) => s.template_id === w.id && s.local_date === selected && s.finished_at),
      href: '/treinos',
    })),
  ];

  const habitsDone = habitsToday.filter((h) => isDone(h, valueOf(h.id))).length;
  const progress = dayProgress({
    habitsDue: selected <= todayIso ? habitsToday.length : 0,
    habitsDone: selected <= todayIso ? habitsDone : 0,
    tasksDue: openOfSelected.length + ofSelected.filter((t) => t.status === 'done').length,
    tasksDone: ofSelected.filter((t) => t.status === 'done').length,
  });
  const nowTime = isToday ? hhmm(new Date(), tz) : null;
  const projectsList = projects.data ?? [];

  return (
    <Screen
      title="Dia"
      subtitle={formatLongDate(fromLocal({ ...selectedCivil, hour: 12, minute: 0, second: 0 }, tz), tz)}
      right={<IconButton icon={CalendarDays} label="Ver o mês" onPress={() => router.push({ pathname: '/agenda', params: { date: selected } })} />}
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

      {progress.total ? (
        <View style={styles.progress}>
          <View style={styles.between}>
            <Text variant="label">
              {progress.done} de {progress.total} feitos
            </Text>
            <Text variant="caption" tone="muted">
              tarefas e hábitos
            </Text>
          </View>
          <ProgressBar value={progress.ratio} />
        </View>
      ) : null}

      <QuickAdd dueDate={selected} placeholder={isToday ? 'Nova tarefa… ex.: dentista 15h' : 'Nova tarefa para este dia…'} />

      <View style={styles.section}>
        <View style={styles.between}>
          <Text variant="overline" tone="muted">
            Linha do tempo{timeline.length ? ` · ${timeline.length}` : ''}
          </Text>
          <Button compact variant="ghost" icon={CalendarPlus} label="Evento" onPress={() => router.push({ pathname: '/evento/[id]', params: { id: 'novo', date: selected } })} />
        </View>
        {occurrences.isPending ? <SkeletonCard lines={2} /> : null}
        {occurrences.isError ? <Text tone="danger">Não foi possível carregar a agenda.</Text> : null}
        {timeline.length ? (
          <Timeline items={timeline} nowTime={nowTime} />
        ) : occurrences.data ? (
          <Text variant="label" tone="faint">
            Nada com horário. Escreva a hora junto da tarefa ("reunião 14h") ou crie um evento.
          </Text>
        ) : null}
      </View>

      <View style={styles.section}>
        <View style={styles.between}>
          <Text variant="overline" tone="muted">
            Tarefas
          </Text>
        </View>
        {projectsList.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
            <Chip label="Todos" selected={projectFilter === null} onPress={() => setProjectFilter(null)} />
            {projectsList.map((p) => (
              <Chip key={p.id} label={p.name} selected={projectFilter === p.id} onPress={() => setProjectFilter(projectFilter === p.id ? null : p.id)} />
            ))}
          </ScrollView>
        ) : null}
        {tasks.isPending ? <SkeletonCard /> : null}
        {tasks.isError ? (
          <Card>
            <Text tone="danger">Não foi possível carregar as tarefas. Verifique a conexão.</Text>
          </Card>
        ) : null}
        {tasks.data ? (
          <>
            {isToday ? <TaskSection title="Atrasadas" tone="danger" tasks={groups.overdue} today={today} childrenCount={childrenCount} projects={projectMap} /> : null}
            <TaskSection title={isToday ? 'Para hoje' : 'Neste dia'} tasks={untimedOpen} today={today} childrenCount={childrenCount} projects={projectMap} />
            <TaskSection title="Concluídas" tasks={doneOfSelected.filter((t) => !t.due_time || t.due_date !== selected)} today={today} childrenCount={childrenCount} projects={projectMap} />
            {(isToday ? groups.overdue.length : 0) + untimedOpen.length + doneOfSelected.length + timedTasks.length === 0 ? (
              <Text variant="label" tone="faint">
                {isToday ? 'Nada para hoje. Crie acima ou peça ao Vyron.' : 'Nenhuma tarefa neste dia.'}
              </Text>
            ) : null}
            {isToday && groups.someday.length ? (
              <View style={styles.section}>
                <Pressable accessibilityRole="button" onPress={() => setShowSomeday((v) => !v)} style={styles.between} hitSlop={6}>
                  <Text variant="overline" tone="muted">
                    Sem data · {groups.someday.length}
                  </Text>
                  {showSomeday ? <ChevronUp color={colors.textMuted} size={16} /> : <ChevronDown color={colors.textMuted} size={16} />}
                </Pressable>
                {showSomeday ? <TaskSection title="Sem data" tasks={groups.someday} today={today} childrenCount={childrenCount} projects={projectMap} /> : null}
              </View>
            ) : null}
          </>
        ) : null}
      </View>

      {routinesToday.length ? (
        <View style={styles.section}>
          <View style={styles.between}>
            <Text variant="overline" tone="muted">
              Rotinas · {routinesToday.length}
            </Text>
            <Pressable accessibilityRole="link" onPress={() => router.push('/rotinas')} hitSlop={8}>
              <Text variant="caption" tone="accent">
                Gerenciar
              </Text>
            </Pressable>
          </View>
          {routinesToday.map((r) => (
            <RoutineCard key={r.id} routine={r} date={selected} doneItems={routineLogs.data ?? new Set()} />
          ))}
        </View>
      ) : null}

      <View style={styles.section}>
        <View style={styles.between}>
          <Text variant="overline" tone="muted">
            Hábitos{habitsToday.length ? ` · ${habitsDone}/${habitsToday.length}` : ''}
          </Text>
          <Pressable accessibilityRole="link" onPress={() => router.push('/habitos')} hitSlop={8}>
            <Text variant="caption" tone="accent">
              {habits.data?.length ? 'Gerenciar' : 'Criar hábito'}
            </Text>
          </Pressable>
        </View>
        {selected > todayIso && habitsToday.length ? (
          <Text variant="label" tone="faint">
            Hábitos são marcados no próprio dia.
          </Text>
        ) : (
          habitsToday.map((h) => <HabitRow key={h.id} habit={h} date={selected} value={valueOf(h.id)} />)
        )}
        {habits.data && habitsToday.length === 0 ? (
          <Text variant="label" tone="faint">
            {habits.data.length ? 'Nenhum hábito programado para este dia.' : 'Nenhum hábito ainda.'}
          </Text>
        ) : null}
      </View>

      {!routinesToday.length && routines.data ? (
        <Pressable accessibilityRole="link" onPress={() => router.push('/rotinas')} hitSlop={8}>
          <Text variant="caption" tone="faint" style={{ textAlign: 'center' }}>
            {routines.data.length ? 'Nenhuma rotina neste dia · Gerenciar rotinas' : 'Criar uma rotina (ex.: manhã, noite)'}
          </Text>
        </Pressable>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.sm },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  weekNav: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  todayLink: { alignSelf: 'center', paddingVertical: space.xs },
  filters: { gap: space.sm, paddingRight: space.lg },
  progress: { gap: space.xs },
});
