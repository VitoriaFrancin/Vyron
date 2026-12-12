import { type HabitInput, habitInputSchema } from '@vyron/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { supabase } from '@/lib/supabase';

export type Habit = {
  id: string;
  name: string;
  kind: 'boolean' | 'quantity';
  target: number;
  unit: string | null;
  weekdays: number[] | null;
  reminder_time: string | null;
  icon: string | null;
  color: string | null;
  created_at: string;
};
export type HabitLogRow = { habit_id: string; local_date: string; value: number; note?: string | null };
export type RoutineItem = { id: string; title: string; sort_order: number };
export type Routine = { id: string; name: string; weekdays: number[]; start_time: string | null; reminder: boolean; routine_items: RoutineItem[] };

const HABIT_COLS = 'id, name, kind, target, unit, weekdays, reminder_time, icon, color, created_at';

export function useHabits() {
  return useQuery({
    queryKey: ['habits'],
    queryFn: async (): Promise<Habit[]> => {
      const { data, error } = await supabase.from('habits').select(HABIT_COLS).is('archived_at', null).order('sort_order').order('created_at');
      if (error) throw error;
      return (data as Habit[]).map((h) => ({ ...h, target: Number(h.target) }));
    },
  });
}

export function useHabit(id: string | null) {
  return useQuery({
    enabled: id !== null,
    queryKey: ['habits', id],
    queryFn: async (): Promise<Habit> => {
      const { data, error } = await supabase.from('habits').select(HABIT_COLS).eq('id', id!).single();
      if (error) throw error;
      return { ...(data as Habit), target: Number(data.target) };
    },
  });
}

/** Registros entre duas datas (inclusive), de todos os hábitos ou de um. */
export function useHabitLogs(from: string, to: string, habitId?: string) {
  return useQuery({
    queryKey: ['habit_logs', from, to, habitId ?? 'all'],
    queryFn: async (): Promise<HabitLogRow[]> => {
      let q = supabase.from('habit_logs').select('habit_id, local_date, value, note').gte('local_date', from).lte('local_date', to);
      if (habitId) q = q.eq('habit_id', habitId);
      const { data, error } = await q;
      if (error) throw error;
      return (data as HabitLogRow[]).map((l) => ({ ...l, value: Number(l.value) }));
    },
  });
}

/** Troca a linha (habitId, date) em todas as listas de registros em cache; null remove. */
function patchLogs(qc: ReturnType<typeof useQueryClient>, habitId: string, date: string, patch: (row: HabitLogRow | undefined) => HabitLogRow | null) {
  const snapshots = qc.getQueriesData<HabitLogRow[]>({ queryKey: ['habit_logs'] });
  for (const [key, rows] of snapshots) {
    if (!rows) continue;
    const current = rows.find((r) => r.habit_id === habitId && r.local_date === date);
    const rest = rows.filter((r) => r !== current);
    const next = patch(current);
    qc.setQueryData(key, next ? [...rest, next] : rest);
  }
  return snapshots;
}

/**
 * Grava o valor do dia. 0 apaga o registro, a não ser que o dia tenha nota (aí fica com valor 0 e a nota).
 * Atualização otimista em todas as listas de registros.
 */
export function useSetHabitValue() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ habitId, date, value }: { habitId: string; date: string; value: number }) => {
      const v = z.number().min(0).max(1_000_000).parse(value);
      if (v === 0) {
        const kept = await supabase.from('habit_logs').update({ value: 0 }).eq('habit_id', habitId).eq('local_date', date).not('note', 'is', null);
        if (kept.error) throw kept.error;
        const { error } = await supabase.from('habit_logs').delete().eq('habit_id', habitId).eq('local_date', date).is('note', null);
        if (error) throw error;
        return;
      }
      const { error } = await supabase.from('habit_logs').upsert({ habit_id: habitId, local_date: date, value: v }, { onConflict: 'habit_id,local_date' });
      if (error) throw error;
    },
    onMutate: async ({ habitId, date, value }) => {
      await qc.cancelQueries({ queryKey: ['habit_logs'] });
      const snapshots = patchLogs(qc, habitId, date, (row) =>
        value === 0 && !row?.note ? null : { habit_id: habitId, local_date: date, value, note: row?.note ?? null },
      );
      return { snapshots };
    },
    onError: (_e, _v, ctx) => ctx?.snapshots.forEach(([key, data]) => qc.setQueryData(key, data)),
    onSettled: () => qc.invalidateQueries({ queryKey: ['habit_logs'] }),
  });
}

/** Nota do dia (até 500 caracteres). Vazia apaga a nota; sem nota e sem valor, o registro some. */
export function useSetHabitNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ habitId, date, note, value }: { habitId: string; date: string; note: string; value: number }) => {
      const text = z.string().trim().max(500, 'Nota muito longa').parse(note);
      const { error } =
        !text && value === 0
          ? await supabase.from('habit_logs').delete().eq('habit_id', habitId).eq('local_date', date)
          : await supabase
              .from('habit_logs')
              .upsert({ habit_id: habitId, local_date: date, value, note: text || null }, { onConflict: 'habit_id,local_date' });
      if (error) throw error;
    },
    onMutate: async ({ habitId, date, note, value }) => {
      await qc.cancelQueries({ queryKey: ['habit_logs'] });
      const text = note.trim();
      const snapshots = patchLogs(qc, habitId, date, () => (!text && value === 0 ? null : { habit_id: habitId, local_date: date, value, note: text || null }));
      return { snapshots };
    },
    onError: (_e, _v, ctx) => ctx?.snapshots.forEach(([key, data]) => qc.setQueryData(key, data)),
    onSettled: () => qc.invalidateQueries({ queryKey: ['habit_logs'] }),
  });
}

export function useSaveHabit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string | null; input: HabitInput }): Promise<Habit> => {
      const valid = habitInputSchema.parse(input);
      const row = { ...valid, unit: valid.kind === 'quantity' ? valid.unit : null };
      const { data, error } = id
        ? await supabase.from('habits').update(row).eq('id', id).select(HABIT_COLS).single()
        : await supabase.from('habits').insert(row).select(HABIT_COLS).single();
      if (error) throw error;
      return data as Habit;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['habits'] }),
  });
}

/** Arquivar mantém o histórico (sequências e mapa de calor) e tira o hábito das listas. */
export function useArchiveHabit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('habits').update({ archived_at: new Date().toISOString() }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['habits'] }),
  });
}

// ---------------- Rotinas ----------------

export const routineInputSchema = z
  .object({
    name: z.string().trim().min(1, 'Informe um nome').max(80),
    weekdays: z.array(z.number().int().min(0).max(6)).min(1, 'Escolha ao menos um dia'),
    start_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable(),
    reminder: z.boolean(),
    items: z.array(z.object({ id: z.string().optional(), title: z.string().trim().min(1).max(120) })).max(50),
  })
  .refine((r) => !r.reminder || r.start_time, { message: 'Lembrete precisa de horário', path: ['start_time'] });
export type RoutineInput = z.infer<typeof routineInputSchema>;

const ROUTINE_COLS = 'id, name, weekdays, start_time, reminder, routine_items(id, title, sort_order)';

export function useRoutines() {
  return useQuery({
    queryKey: ['routines'],
    queryFn: async (): Promise<Routine[]> => {
      const { data, error } = await supabase.from('routines').select(ROUTINE_COLS).is('archived_at', null).order('start_time', { nullsFirst: false });
      if (error) throw error;
      return (data as Routine[]).map((r) => ({ ...r, routine_items: [...r.routine_items].sort((a, b) => a.sort_order - b.sort_order) }));
    },
  });
}

export function useRoutineLogs(date: string) {
  return useQuery({
    queryKey: ['routine_logs', date],
    queryFn: async (): Promise<Set<string>> => {
      const { data, error } = await supabase.from('routine_item_logs').select('item_id').eq('local_date', date);
      if (error) throw error;
      return new Set(data.map((r) => r.item_id as string));
    },
  });
}

export function useToggleRoutineItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ itemId, date, done }: { itemId: string; date: string; done: boolean }) => {
      const { error } = done
        ? await supabase.from('routine_item_logs').upsert({ item_id: itemId, local_date: date }, { onConflict: 'item_id,local_date' })
        : await supabase.from('routine_item_logs').delete().eq('item_id', itemId).eq('local_date', date);
      if (error) throw error;
    },
    onMutate: async ({ itemId, date, done }) => {
      await qc.cancelQueries({ queryKey: ['routine_logs', date] });
      const previous = qc.getQueryData<Set<string>>(['routine_logs', date]);
      const next = new Set(previous ?? []);
      if (done) next.add(itemId);
      else next.delete(itemId);
      qc.setQueryData(['routine_logs', date], next);
      return { previous, date };
    },
    onError: (_e, _v, ctx) => ctx && qc.setQueryData(['routine_logs', ctx.date], ctx.previous),
    onSettled: (_d, _e, v) => qc.invalidateQueries({ queryKey: ['routine_logs', v.date] }),
  });
}

/** Salva a rotina e sincroniza os passos (cria, renomeia, reordena e remove). Marcações dos passos mantidos são preservadas. */
export function useSaveRoutine() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string | null; input: RoutineInput }): Promise<Routine> => {
      const v = routineInputSchema.parse(input);
      const row = { name: v.name, weekdays: v.weekdays, start_time: v.start_time, reminder: v.reminder };
      const { data, error } = id
        ? await supabase.from('routines').update(row).eq('id', id).select('id').single()
        : await supabase.from('routines').insert(row).select('id').single();
      if (error) throw error;
      const routineId = data.id as string;
      const keep = v.items.filter((i) => i.id).map((i) => i.id!);
      let del = supabase.from('routine_items').delete().eq('routine_id', routineId);
      if (keep.length) del = del.not('id', 'in', `(${keep.join(',')})`);
      const d = await del;
      if (d.error) throw d.error;
      for (const [index, item] of v.items.entries()) {
        const res = item.id
          ? await supabase.from('routine_items').update({ title: item.title, sort_order: index }).eq('id', item.id)
          : await supabase.from('routine_items').insert({ routine_id: routineId, title: item.title, sort_order: index });
        if (res.error) throw res.error;
      }
      const { data: saved, error: e2 } = await supabase.from('routines').select(ROUTINE_COLS).eq('id', routineId).single();
      if (e2) throw e2;
      return saved as Routine;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['routines'] }),
  });
}

export function useArchiveRoutine() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('routines').update({ archived_at: new Date().toISOString() }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['routines'] }),
  });
}
