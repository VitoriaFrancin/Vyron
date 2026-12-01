import { addDays, civilFromIso, civilToIso, type CivilDate, formatLongDate, fromLocal, groupOpenTasks, today as todayIn, weekRange } from '@vyron/core';
import { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { type Task, useTasks } from '@/features/planner/api';
import { QuickAdd } from '@/features/planner/QuickAdd';
import { TaskRow } from '@/features/planner/TaskRow';
import { useProfile } from '@/features/profile/useProfile';
import { Card, Screen, Text, WeekStrip, type WeekDay } from '@/ui/components';
import { colors, space } from '@/ui/tokens';

const WEEKDAY = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

function Section({ title, tasks, today, childrenCount }: { title: string; tasks: Task[]; today: CivilDate; childrenCount: Map<string, number> }) {
  if (tasks.length === 0) return null;
  return (
    <View style={styles.section}>
      <Text variant="overline" tone="muted">
        {title} · {tasks.length}
      </Text>
      {tasks.map((t) => (
        <TaskRow key={t.id} task={t} today={today} subtasks={childrenCount.get(t.id) ?? 0} />
      ))}
    </View>
  );
}

export default function DiaScreen() {
  const tz = useProfile().data?.timezone ?? 'America/Sao_Paulo';
  const today = todayIn(tz);
  const todayIso = civilToIso(today);
  const [selected, setSelected] = useState(todayIso);
  const tasks = useTasks();

  const week = weekRange(today, tz);
  const all = tasks.data ?? [];
  const roots = all.filter((t) => !t.parent_task_id);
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
    <Screen title="Dia" subtitle={formatLongDate(fromLocal({ ...civilFromIso(selected), hour: 12, minute: 0, second: 0 }, tz), tz)}>
      <WeekStrip days={days} selected={selected} onSelect={setSelected} />
      <QuickAdd dueDate={selected} placeholder={isToday ? 'Nova tarefa para hoje…' : 'Nova tarefa para este dia…'} />

      {tasks.isPending ? <ActivityIndicator color={colors.accent} /> : null}
      {tasks.isError ? (
        <Card title="Erro">
          <Text tone="danger">Não foi possível carregar as tarefas. Verifique a conexão.</Text>
        </Card>
      ) : null}

      {tasks.data ? (
        isToday ? (
          <>
            <Section title="Atrasadas" tasks={groups.overdue} today={today} childrenCount={childrenCount} />
            <Section title="Hoje" tasks={groups.today} today={today} childrenCount={childrenCount} />
            <Section title="Sem data" tasks={groups.someday} today={today} childrenCount={childrenCount} />
            <Section title="Concluídas hoje" tasks={doneOfSelected} today={today} childrenCount={childrenCount} />
            {groups.overdue.length + groups.today.length + groups.someday.length + doneOfSelected.length === 0 ? (
              <Text tone="muted" style={styles.empty}>
                Nada para hoje. Adicione uma tarefa acima ou peça ao Vyron.
              </Text>
            ) : null}
          </>
        ) : (
          <>
            <Section title="Tarefas do dia" tasks={ofSelected} today={today} childrenCount={childrenCount} />
            <Section title="Concluídas" tasks={doneOfSelected} today={today} childrenCount={childrenCount} />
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
  empty: { textAlign: 'center', paddingVertical: space.xl },
});
