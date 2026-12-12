import { addDays, civilToIso, rotationFor, rotationPlan, templatesFor, today as todayIn } from '@vyron/core';

import { useProfile } from '@/features/profile/useProfile';

import { type Template, useSessions, useTemplates, useWorkoutSettings } from './api';

/**
 * Treinos previstos por dia. No modo fila (1 → 2 → 3) o treino segue a sequência e quem falta remarca;
 * no modo normal vale o dia da semana de cada ficha.
 */
export function useWorkoutPlan() {
  const tz = useProfile().data?.timezone ?? 'America/Sao_Paulo';
  const today = todayIn(tz);
  const templates = useTemplates();
  const settings = useWorkoutSettings();
  const sessions = useSessions(civilToIso(addDays(today, -60)));
  const ready = Boolean(templates.data && settings.data && sessions.data);
  const rotation = settings.data?.rotation ?? false;
  const tpl = templates.data ?? [];
  const ses = sessions.data ?? [];

  return {
    ready,
    rotation,
    sessions: ses,
    templates: tpl,
    plan: rotation ? rotationPlan(tpl, ses, today) : null,
    /** Treinos previstos numa data. */
    forDate(date: string): Template[] {
      if (!rotation) return templatesFor(tpl, date);
      if (date < civilToIso(today)) {
        // Passado: o que foi de fato treinado naquele dia.
        const ids = new Set(ses.filter((x) => x.local_date === date && x.finished_at).map((x) => x.template_id));
        return tpl.filter((t) => ids.has(t.id));
      }
      const t = rotationFor(tpl, ses, date, today);
      return t ? [t] : [];
    },
  };
}
