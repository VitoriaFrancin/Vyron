import { z } from 'zod';

import { parseRRule, UnsupportedRRuleError } from './recurrence.ts';

/** Opções de repetição oferecidas na interface (geram RRULE). */
export const REPEAT_PRESETS = {
  none: null,
  daily: 'FREQ=DAILY',
  weekdays: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR',
  weekly: 'FREQ=WEEKLY',
  monthly: 'FREQ=MONTHLY',
  yearly: 'FREQ=YEARLY',
} as const;
export type RepeatPreset = keyof typeof REPEAT_PRESETS;

export const REPEAT_LABELS: Record<RepeatPreset, string> = {
  none: 'Não repete',
  daily: 'Todo dia',
  weekdays: 'Dias úteis',
  weekly: 'Toda semana',
  monthly: 'Todo mês',
  yearly: 'Todo ano',
};

/** Monta a RRULE a partir da opção e de uma data final opcional (AAAA-MM-DD, inclusiva). */
export function buildRRule(preset: RepeatPreset, untilIso?: string | null): string | null {
  const base = REPEAT_PRESETS[preset];
  if (!base) return null;
  return untilIso ? `${base};UNTIL=${untilIso.replaceAll('-', '')}` : base;
}

/** Identifica a opção e a data final de uma RRULE existente (null se não for uma das opções). */
export function presetFromRRule(rrule: string | null): { preset: RepeatPreset; until: string | null } | null {
  if (!rrule) return { preset: 'none', until: null };
  const m = /;UNTIL=(\d{4})(\d{2})(\d{2})(?:T\d{6}Z?)?$/.exec(rrule);
  const base = m ? rrule.slice(0, m.index) : rrule;
  const preset = (Object.keys(REPEAT_PRESETS) as RepeatPreset[]).find((k) => REPEAT_PRESETS[k] === base);
  return preset ? { preset, until: m ? `${m[1]}-${m[2]}-${m[3]}` : null } : null;
}

const rruleSchema = z
  .string()
  .max(300)
  .refine((r) => {
    try {
      parseRRule(r);
      return true;
    } catch (e) {
      if (e instanceof UnsupportedRRuleError) return false;
      throw e;
    }
  }, 'Repetição não suportada');

/** Mesmas regras da tabela public.calendar_events (eventos criados no Vyron). */
export const eventInputSchema = z
  .object({
    title: z.string().trim().min(1, 'Informe um título').max(200, 'Título muito longo'),
    notes: z.string().max(5000).nullish(),
    location: z.string().max(300).nullish(),
    starts_at: z.iso.datetime({ offset: true }),
    ends_at: z.iso.datetime({ offset: true }),
    all_day: z.boolean().default(false),
    timezone: z.string().min(1),
    rrule: rruleSchema.nullish(),
  })
  .refine((e) => new Date(e.ends_at) >= new Date(e.starts_at), { message: 'O fim deve ser depois do início', path: ['ends_at'] });
export type EventInput = z.infer<typeof eventInputSchema>;
