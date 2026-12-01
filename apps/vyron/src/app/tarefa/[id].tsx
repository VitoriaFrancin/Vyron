import { PRIORITY_LABELS, taskInputSchema, today as todayIn } from '@vyron/core';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Trash2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, StyleSheet, View } from 'react-native';

import { useCreateTask, useDeleteTask, useTask, useTasks, useUpdateTask } from '@/features/planner/api';
import { DateField, TimeField } from '@/features/planner/DateTimeFields';
import { ProjectPicker } from '@/features/planner/ProjectPicker';
import { ReminderPicker } from '@/features/planner/ReminderPicker';
import { syncReminder, useInvalidateReminder, useReminderOffset } from '@/features/planner/reminders';
import { TaskRow } from '@/features/planner/TaskRow';
import { useProfile } from '@/features/profile/useProfile';
import { Button, Card, Chip, Screen, Text, TextField } from '@/ui/components';
import { colors, space } from '@/ui/tokens';

function confirm(message: string, onYes: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm(message)) onYes();
    return;
  }
  Alert.alert('Confirmar', message, [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Apagar', style: 'destructive', onPress: onYes },
  ]);
}

export default function TarefaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const task = useTask(id);
  const all = useTasks();
  const update = useUpdateTask();
  const remove = useDeleteTask();
  const createSub = useCreateTask();
  const tz = useProfile().data?.timezone ?? 'America/Sao_Paulo';

  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [priority, setPriority] = useState(0);
  const [dueDate, setDueDate] = useState<string | null>(null);
  const [dueTime, setDueTime] = useState<string | null>(null);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [reminder, setReminder] = useState<number | null>(null);
  const [reminderNote, setReminderNote] = useState<string | null>(null);
  const reminderQuery = useReminderOffset({ kind: 'task', id });
  const invalidateReminder = useInvalidateReminder();
  useEffect(() => {
    if (reminderQuery.data !== undefined) setReminder(reminderQuery.data);
  }, [reminderQuery.data]);
  const [subtitle, setSubtitle] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!task.data) return;
    setTitle(task.data.title);
    setNotes(task.data.notes ?? '');
    setPriority(task.data.priority);
    setDueDate(task.data.due_date);
    setDueTime(task.data.due_time?.slice(0, 5) ?? null);
    setProjectId(task.data.project_id);
  }, [task.data]);

  const input = {
    title,
    notes: notes.trim() === '' ? null : notes,
    priority,
    due_date: dueDate,
    due_time: dueDate ? dueTime : null,
    project_id: projectId,
    parent_task_id: task.data?.parent_task_id ?? null,
  };
  const validation = taskInputSchema.safeParse(input);
  const subtasks = (all.data ?? []).filter((t) => t.parent_task_id === id);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/dia'));

  if (task.isPending) {
    return (
      <Screen title="Tarefa">
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }
  if (task.isError || !task.data) {
    return (
      <Screen title="Tarefa">
        <Text tone="danger">Tarefa não encontrada.</Text>
        <Button label="Voltar" variant="secondary" icon={ArrowLeft} onPress={back} />
      </Screen>
    );
  }

  return (
    <Screen title={task.data.parent_task_id ? 'Subtarefa' : 'Tarefa'}>
      <Card>
        <TextField
          label="Título"
          value={title}
          onChangeText={(v) => {
            setTitle(v);
            setSaved(false);
          }}
          maxLength={200}
          error={!validation.success && validation.error.issues.some((i) => i.path[0] === 'title') ? 'Informe um título' : null}
        />
        <TextField
          label="Notas"
          value={notes}
          onChangeText={(v) => {
            setNotes(v);
            setSaved(false);
          }}
          multiline
          maxLength={5000}
          style={{ minHeight: 96, textAlignVertical: 'top' }}
        />
        <View style={styles.row}>
          <DateField
            label="Data"
            value={dueDate}
            onChange={(v) => {
              setDueDate(v);
              if (!v) setDueTime(null);
              setSaved(false);
            }}
          />
          {dueDate ? (
            <TimeField
              label="Hora"
              value={dueTime}
              onChange={(v) => {
                setDueTime(v);
                setSaved(false);
              }}
            />
          ) : null}
        </View>
        <Text variant="label" tone="muted">
          Prioridade
        </Text>
        <View style={styles.chips}>
          {PRIORITY_LABELS.map((label, i) => (
            <Chip
              key={label}
              label={label}
              selected={priority === i}
              onPress={() => {
                setPriority(i);
                setSaved(false);
              }}
            />
          ))}
        </View>
        {!task.data.parent_task_id ? (
          <ProjectPicker
            value={projectId}
            onChange={(v) => {
              setProjectId(v);
              setSaved(false);
            }}
          />
        ) : null}
        <ReminderPicker
          value={reminder}
          onChange={(v) => {
            setReminder(v);
            setSaved(false);
          }}
          hint={reminder !== null && !dueDate ? 'Defina uma data para receber o lembrete (sem hora, vale 09:00).' : null}
        />
        {update.isError ? <Text tone="danger">Não foi possível salvar.</Text> : null}
        {reminderNote ? <Text tone="muted">{reminderNote}</Text> : null}
        {saved ? <Text tone="success">Salvo.</Text> : null}
        <Button
          label="Salvar"
          disabled={!validation.success}
          loading={update.isPending}
          onPress={() =>
            update.mutate(
              { id, input },
              {
                onSuccess: async () => {
                  setSaved(true);
                  try {
                    const ok = await syncReminder({ kind: 'task', id }, reminder, { due_date: dueDate, due_time: dueDate ? dueTime : null, timezone: tz });
                    setReminderNote(ok ? null : 'Lembrete não agendado: o horário já passou ou a tarefa não tem data.');
                  } catch {
                    setReminderNote('Tarefa salva, mas não foi possível agendar o lembrete.');
                  }
                  invalidateReminder({ kind: 'task', id });
                },
              },
            )
          }
        />
      </Card>

      {!task.data.parent_task_id ? (
        <Card title={`Subtarefas · ${subtasks.length}`}>
          {subtasks.map((s) => (
            <TaskRow key={s.id} task={s} today={todayIn(tz)} />
          ))}
          <TextField
            label="Nova subtarefa"
            value={subtitle}
            onChangeText={setSubtitle}
            maxLength={200}
            onSubmitEditing={() => {
              if (subtitle.trim()) createSub.mutate({ title: subtitle, parent_task_id: id, priority: 0 }, { onSuccess: () => setSubtitle('') });
            }}
            returnKeyType="done"
          />
          <Button
            compact
            variant="secondary"
            label="Adicionar subtarefa"
            disabled={!subtitle.trim()}
            loading={createSub.isPending}
            onPress={() => createSub.mutate({ title: subtitle, parent_task_id: id, priority: 0 }, { onSuccess: () => setSubtitle('') })}
          />
        </Card>
      ) : null}

      <Button label="Voltar" variant="secondary" icon={ArrowLeft} onPress={back} />
      <Button
        label="Apagar tarefa"
        variant="danger"
        icon={Trash2}
        loading={remove.isPending}
        onPress={() => confirm(`Apagar "${task.data!.title}"?`, () => remove.mutate(id, { onSuccess: back }))}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
