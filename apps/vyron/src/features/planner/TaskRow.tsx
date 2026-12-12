import { type CivilDate, dueLabel } from '@vyron/core';
import { router } from 'expo-router';
import { Check } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text, useToast } from '@/ui/components';
import { haptic } from '@/ui/haptics';
import { colors, radius, space } from '@/ui/tokens';

import { type Task, useSetTaskStatus } from './api';
import { projectColor } from './ProjectPicker';

const PRIORITY_COLOR = ['transparent', colors.textMuted, colors.warning, colors.danger];

export function TaskRow({ task, today, subtasks = 0, project }: { task: Task; today: CivilDate; subtasks?: number; project?: { name: string; color: string } }) {
  const setStatus = useSetTaskStatus();
  const toast = useToast();
  const done = task.status === 'done';
  const label = dueLabel(task.due_date, task.due_time, today);
  const overdue = !done && label?.startsWith('Atrasada');

  return (
    <View style={[styles.row, done && styles.done]}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done }}
        accessibilityLabel={done ? `Reabrir ${task.title}` : `Concluir ${task.title}`}
        hitSlop={10}
        onPress={() => {
          if (done) return setStatus.mutate({ id: task.id, status: 'todo' });
          haptic.success();
          setStatus.mutate(
            { id: task.id, status: 'done' },
            { onSuccess: () => toast.show('Tarefa concluída', { tone: 'success', action: { label: 'Desfazer', onPress: () => setStatus.mutate({ id: task.id, status: 'todo' }) } }) },
          );
        }}
        style={[styles.check, done && styles.checkOn]}
      >
        {done ? <Check color={colors.bg} size={14} strokeWidth={3} /> : null}
      </Pressable>
      <Pressable style={styles.body} onPress={() => router.push(`/tarefa/${task.id}`)} accessibilityRole="button">
        <Text style={done ? styles.strike : undefined} tone={done ? 'faint' : 'default'} numberOfLines={2}>
          {task.title}
        </Text>
        {label || subtasks > 0 || project ? (
          <View style={styles.meta}>
            {label ? (
              <Text variant="caption" tone={overdue ? 'danger' : 'muted'}>
                {label}
              </Text>
            ) : null}
            {project ? (
              <Text variant="caption" style={{ color: projectColor(project.color) }} numberOfLines={1}>
                ● {project.name}
              </Text>
            ) : null}
            {subtasks > 0 ? (
              <Text variant="caption" tone="muted">
                {subtasks} subtarefa{subtasks > 1 ? 's' : ''}
              </Text>
            ) : null}
          </View>
        ) : null}
      </Pressable>
      {task.priority > 0 && !done ? (
        <View style={[styles.priority, { backgroundColor: PRIORITY_COLOR[task.priority] }]} accessibilityLabel={`Prioridade ${task.priority}`} />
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
  done: { opacity: 0.6 },
  check: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderColor: colors.petrolLight, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: colors.petrolLight },
  body: { flex: 1, gap: 2 },
  meta: { flexDirection: 'row', gap: space.md },
  strike: { textDecorationLine: 'line-through' },
  priority: { width: 8, height: 8, borderRadius: 4 },
});
