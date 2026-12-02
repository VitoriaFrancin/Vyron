import { civilToIso, lastSessionSets, today as todayIn } from '@vyron/core';
import { router } from 'expo-router';

import { useProfile } from '@/features/profile/useProfile';

import { type SetRow, type Template, useExercises, useSetHistory, useStartSession } from './api';

/** Cria a sessão a partir da ficha, com as séries pré-preenchidas pela última vez de cada exercício. */
export function useStartFromTemplate() {
  const tz = useProfile().data?.timezone ?? 'America/Sao_Paulo';
  const history = useSetHistory();
  const exercises = useExercises();
  const startSession = useStartSession();

  function buildPrefill(t: Template): Omit<SetRow, 'session_id'>[] {
    const rows: Omit<SetRow, 'session_id'>[] = [];
    t.workout_template_exercises.forEach((te, slot) => {
      const ex = exercises.data?.find((e) => e.id === te.exercise_id);
      const last = lastSessionSets(history.data ?? [], te.exercise_id);
      if (ex?.kind === 'cardio') {
        const l = last[0];
        rows.push({
          exercise_id: te.exercise_id,
          slot,
          set_no: 1,
          reps: null,
          weight_kg: null,
          duration_s: te.target_minutes ? te.target_minutes * 60 : (l?.duration_s ?? null),
          distance_m: te.target_km ? Math.round(te.target_km * 1000) : (l?.distance_m ?? null),
          done: false,
        });
        return;
      }
      const count = te.target_sets ?? (last.length || 3);
      const targetReps = te.target_reps ? Number.parseInt(te.target_reps, 10) || null : null;
      for (let i = 0; i < count; i++) {
        const l = last[i] ?? last.at(-1);
        rows.push({
          exercise_id: te.exercise_id,
          slot,
          set_no: i + 1,
          reps: l?.reps ?? targetReps,
          weight_kg: l?.weight_kg ?? null,
          duration_s: null,
          distance_m: null,
          done: false,
        });
      }
    });
    return rows;
  }

  return {
    isPending: startSession.isPending || history.isPending || exercises.isPending,
    error: startSession.error,
    start(t: Template) {
      startSession.mutate(
        { template: t, name: t.name, localDate: civilToIso(todayIn(tz)), prefill: buildPrefill(t) },
        { onSuccess: (id) => router.push(`/treino/${id}`) },
      );
    },
  };
}
