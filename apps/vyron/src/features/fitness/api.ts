import type { ExerciseKind, SetLog } from '@vyron/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

export type Exercise = { id: string; user_id: string | null; name: string; muscle_group: string; kind: ExerciseKind; demo: string | null };
export type TemplateExercise = {
  id: string;
  exercise_id: string;
  position: number;
  target_sets: number | null;
  target_reps: string | null;
  target_minutes: number | null;
  target_km: number | null;
};
export type Template = {
  id: string;
  name: string;
  weekdays: number[] | null;
  reminder_time: string | null;
  sort_order: number;
  workout_template_exercises: TemplateExercise[];
};
export type Session = { id: string; template_id: string | null; name: string; local_date: string; started_at: string; finished_at: string | null };
export type SetRow = {
  id?: string;
  session_id: string;
  exercise_id: string;
  slot: number;
  set_no: number;
  reps: number | null;
  weight_kg: number | null;
  duration_s: number | null;
  distance_m: number | null;
  done: boolean;
};

const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const normSet = (s: SetRow): SetRow => ({ ...s, weight_kg: n(s.weight_kg), reps: n(s.reps), duration_s: n(s.duration_s), distance_m: n(s.distance_m) });

export function useExercises() {
  return useQuery({
    queryKey: ['fit', 'exercises'],
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<Exercise[]> => {
      const { data, error } = await supabase.from('exercises').select('id, user_id, name, muscle_group, kind, demo').is('archived_at', null).order('name');
      if (error) throw error;
      return data as Exercise[];
    },
  });
}

export function useCreateExercise() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { name: string; muscle_group: string; kind: ExerciseKind }) => {
      const { data, error } = await supabase.from('exercises').insert(input).select('id').single();
      if (error) throw error;
      return data as { id: string };
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['fit', 'exercises'] }),
  });
}

const TPL_COLS = 'id, name, weekdays, reminder_time, sort_order, workout_template_exercises(id, exercise_id, position, target_sets, target_reps, target_minutes, target_km)';
const normTpl = (t: Template): Template => ({
  ...t,
  reminder_time: t.reminder_time ? t.reminder_time.slice(0, 5) : null,
  workout_template_exercises: [...t.workout_template_exercises].map((e) => ({ ...e, target_km: n(e.target_km) })).sort((a, b) => a.position - b.position),
});

export function useTemplates() {
  return useQuery({
    queryKey: ['fit', 'templates'],
    queryFn: async (): Promise<Template[]> => {
      const { data, error } = await supabase.from('workout_templates').select(TPL_COLS).is('archived_at', null).order('sort_order').order('created_at');
      if (error) throw error;
      return (data as Template[]).map(normTpl);
    },
  });
}

export function useTemplate(id: string | null) {
  return useQuery({
    enabled: id !== null,
    queryKey: ['fit', 'templates', id],
    queryFn: async (): Promise<Template> => {
      const { data, error } = await supabase.from('workout_templates').select(TPL_COLS).eq('id', id!).single();
      if (error) throw error;
      return normTpl(data as Template);
    },
  });
}

export type TemplateDraft = {
  name: string;
  weekdays: number[] | null;
  reminder_time: string | null;
  exercises: Omit<TemplateExercise, 'id' | 'position'>[];
};

/** Salva a ficha e substitui a lista de exercícios (ordem = posição na lista). */
export function useSaveTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, draft }: { id: string | null; draft: TemplateDraft }) => {
      const row = { name: draft.name, weekdays: draft.weekdays, reminder_time: draft.reminder_time };
      const q = id ? supabase.from('workout_templates').update(row).eq('id', id) : supabase.from('workout_templates').insert(row);
      const { data, error } = await q.select('id').single();
      if (error) throw error;
      const tplId = (data as { id: string }).id;
      const del = await supabase.from('workout_template_exercises').delete().eq('template_id', tplId);
      if (del.error) throw del.error;
      if (draft.exercises.length) {
        const ins = await supabase.from('workout_template_exercises').insert(draft.exercises.map((e, i) => ({ ...e, template_id: tplId, position: i })));
        if (ins.error) throw ins.error;
      }
      return tplId;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['fit'] }),
  });
}

export function useArchiveTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('workout_templates').update({ archived_at: new Date().toISOString() }).eq('id', id);
      if (error) throw error;
      await supabase.from('reminders').delete().eq('workout_id', id).is('sent_at', null);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['fit'] }),
  });
}

export function useSessions(fromDate: string) {
  return useQuery({
    queryKey: ['fit', 'sessions', fromDate],
    queryFn: async (): Promise<Session[]> => {
      const { data, error } = await supabase
        .from('workout_sessions')
        .select('id, template_id, name, local_date, started_at, finished_at')
        .gte('local_date', fromDate)
        .order('local_date', { ascending: false })
        .order('started_at', { ascending: false });
      if (error) throw error;
      return data as Session[];
    },
  });
}

export function useSession(id: string) {
  return useQuery({
    queryKey: ['fit', 'session', id],
    queryFn: async () => {
      const [s, sets] = await Promise.all([
        supabase.from('workout_sessions').select('id, template_id, name, local_date, started_at, finished_at').eq('id', id).single(),
        supabase.from('workout_sets').select('id, session_id, exercise_id, slot, set_no, reps, weight_kg, duration_s, distance_m, done').eq('session_id', id).order('slot').order('set_no'),
      ]);
      if (s.error) throw s.error;
      if (sets.error) throw sets.error;
      return { session: s.data as Session, sets: (sets.data as SetRow[]).map(normSet) };
    },
  });
}

/** Todas as séries concluídas (histórico para pré-preencher, recordes e gráficos). */
export function useSetHistory() {
  return useQuery({
    queryKey: ['fit', 'history'],
    queryFn: async (): Promise<SetLog[]> => {
      const out: SetLog[] = [];
      for (let page = 0; page < 20; page++) {
        const { data, error } = await supabase
          .from('workout_sets')
          .select('session_id, exercise_id, reps, weight_kg, duration_s, distance_m, done, workout_sessions!inner(local_date)')
          .eq('done', true)
          .order('created_at')
          .range(page * 1000, page * 1000 + 999);
        if (error) throw error;
        for (const r of data as unknown as (SetRow & { workout_sessions: { local_date: string } })[]) {
          out.push({ ...normSet(r), date: r.workout_sessions.local_date });
        }
        if (data.length < 1000) break;
      }
      return out;
    },
  });
}

export function useStartSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (p: { template: Template | null; name: string; localDate: string; prefill: Omit<SetRow, 'session_id'>[] }) => {
      const { data, error } = await supabase
        .from('workout_sessions')
        .insert({ template_id: p.template?.id ?? null, name: p.name, local_date: p.localDate })
        .select('id')
        .single();
      if (error) throw error;
      const id = (data as { id: string }).id;
      if (p.prefill.length) {
        const ins = await supabase.from('workout_sets').insert(p.prefill.map((s) => ({ ...s, session_id: id })));
        if (ins.error) throw ins.error;
      }
      return id;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['fit'] }),
  });
}

/** Grava uma série (cria ou atualiza pela posição). */
export function useSaveSet() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (s: SetRow) => {
      const { id: _id, ...row } = s;
      const { error } = await supabase.from('workout_sets').upsert(row, { onConflict: 'session_id,slot,set_no' });
      if (error) throw error;
    },
    // aguarda o recarregamento para a tela não piscar com o valor antigo
    onSuccess: (_d, s) =>
      Promise.all([qc.invalidateQueries({ queryKey: ['fit', 'session', s.session_id] }), qc.invalidateQueries({ queryKey: ['fit', 'history'] })]),
  });
}

export function useDeleteSet() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (s: Pick<SetRow, 'session_id' | 'slot' | 'set_no'>) => {
      const { error } = await supabase.from('workout_sets').delete().eq('session_id', s.session_id).eq('slot', s.slot).eq('set_no', s.set_no);
      if (error) throw error;
    },
    onSuccess: (_d, s) => qc.invalidateQueries({ queryKey: ['fit', 'session', s.session_id] }),
  });
}

export function useFinishSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, finished }: { id: string; finished: boolean }) => {
      // séries não marcadas não contam: são removidas ao concluir
      if (finished) await supabase.from('workout_sets').delete().eq('session_id', id).eq('done', false);
      const { error } = await supabase.from('workout_sessions').update({ finished_at: finished ? new Date().toISOString() : null }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['fit'] }),
  });
}

export function useDeleteSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('workout_sessions').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['fit'] }),
  });
}

export function useWorkoutSettings() {
  return useQuery({
    queryKey: ['fit', 'settings'],
    queryFn: async (): Promise<{ weekly_goal: number; rotation: boolean }> => {
      const { data, error } = await supabase.from('workout_settings').select('weekly_goal, rotation').maybeSingle();
      if (error) throw error;
      return { weekly_goal: data?.weekly_goal ?? 3, rotation: data?.rotation ?? false };
    },
  });
}

export function useSetWeeklyGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (goal: number) => {
      const { error } = await supabase.from('workout_settings').upsert({ weekly_goal: goal });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['fit', 'settings'] }),
  });
}

export function useSetRotation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (rotation: boolean) => {
      const { error } = await supabase.from('workout_settings').upsert({ rotation });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['fit', 'settings'] }),
  });
}
