import { type TaskInput, taskInputSchema, type TaskStatus } from '@vyron/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

export type Task = {
  id: string;
  title: string;
  notes: string | null;
  status: TaskStatus;
  priority: number;
  due_date: string | null;
  due_time: string | null;
  project_id: string | null;
  parent_task_id: string | null;
  sort_order: number;
  completed_at: string | null;
  created_at: string;
};

const COLUMNS = 'id, title, notes, status, priority, due_date, due_time, project_id, parent_task_id, sort_order, completed_at, created_at';
const KEY = ['tasks'] as const;

/** Tarefas abertas + concluídas nos últimos 2 dias (para poder desfazer). Subtarefas incluídas. */
export function useTasks() {
  return useQuery({
    queryKey: KEY,
    queryFn: async (): Promise<Task[]> => {
      const since = new Date(Date.now() - 2 * 86_400_000).toISOString();
      const { data, error } = await supabase
        .from('tasks')
        .select(COLUMNS)
        .is('deleted_at', null)
        .or(`status.in.(todo,doing),completed_at.gte.${since}`)
        .order('created_at');
      if (error) throw error;
      return data as Task[];
    },
  });
}

export function useTask(id: string) {
  return useQuery({
    queryKey: [...KEY, id],
    queryFn: async (): Promise<Task> => {
      const { data, error } = await supabase.from('tasks').select(COLUMNS).eq('id', id).is('deleted_at', null).single();
      if (error) throw error;
      return data as Task;
    },
  });
}

function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: KEY });
}

export function useCreateTask() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (input: TaskInput): Promise<string> => {
      const valid = taskInputSchema.parse(input);
      const { data, error } = await supabase.from('tasks').insert(valid).select('id').single();
      if (error) throw error;
      return (data as { id: string }).id;
    },
    onSuccess: invalidate,
  });
}

export function useUpdateTask() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: TaskInput }) => {
      const valid = taskInputSchema.parse(input);
      const { error } = await supabase.from('tasks').update(valid).eq('id', id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

/** Concluir/reabrir com atualização otimista (o círculo responde na hora). */
export function useSetTaskStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: TaskStatus }) => {
      const { error } = await supabase.from('tasks').update({ status }).eq('id', id);
      if (error) throw error;
    },
    onMutate: async ({ id, status }) => {
      await qc.cancelQueries({ queryKey: KEY });
      const previous = qc.getQueryData<Task[]>(KEY);
      qc.setQueryData<Task[]>(KEY, (old) =>
        old?.map((t) => (t.id === id ? { ...t, status, completed_at: status === 'done' ? new Date().toISOString() : null } : t)),
      );
      return { previous };
    },
    onError: (_e, _v, ctx) => ctx?.previous && qc.setQueryData(KEY, ctx.previous),
    onSettled: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

/** Exclusão lógica (deleted_at): mantém histórico e permite recuperar. */
export function useDeleteTask() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('tasks').update({ deleted_at: new Date().toISOString() }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}
