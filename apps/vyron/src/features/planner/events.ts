import { type EventInput, eventInputSchema, expandOccurrences, type Range } from '@vyron/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

export type CalendarEvent = {
  id: string;
  title: string;
  notes: string | null;
  location: string | null;
  starts_at: string;
  ends_at: string;
  all_day: boolean;
  timezone: string;
  rrule: string | null;
  feed_id: string | null;
};
type ExceptionRow = { event_id: string; original_start: string; canceled: boolean; new_starts_at: string | null; new_ends_at: string | null };

export type Occurrence = { event: CalendarEvent; start: Date; end: Date; originalStart: Date; moved: boolean };

const COLUMNS = 'id, title, notes, location, starts_at, ends_at, all_day, timezone, rrule, feed_id';
const KEY = ['events'] as const;

/** Ocorrências (já com repetições e exceções aplicadas) que intersectam o intervalo. */
export function useOccurrences(range: Range) {
  return useQuery({
    queryKey: [...KEY, 'range', range.from.toISOString(), range.to.toISOString()],
    queryFn: async (): Promise<Occurrence[]> => {
      const { data: events, error } = await supabase
        .from('calendar_events')
        .select(COLUMNS)
        .is('deleted_at', null)
        .lt('starts_at', range.to.toISOString())
        .or(`rrule.not.is.null,ends_at.gte.${range.from.toISOString()}`);
      if (error) throw error;
      const recurring = (events as CalendarEvent[]).filter((e) => e.rrule).map((e) => e.id);
      let exceptions: ExceptionRow[] = [];
      if (recurring.length) {
        const res = await supabase
          .from('event_exceptions')
          .select('event_id, original_start, canceled, new_starts_at, new_ends_at')
          .in('event_id', recurring);
        if (res.error) throw res.error;
        exceptions = res.data as ExceptionRow[];
      }
      const out: Occurrence[] = [];
      for (const ev of events as CalendarEvent[]) {
        let occ;
        try {
          occ = expandOccurrences(
            { startsAt: new Date(ev.starts_at), endsAt: new Date(ev.ends_at), timezone: ev.timezone, rrule: ev.rrule },
            range,
            exceptions
              .filter((x) => x.event_id === ev.id)
              .map((x) => ({
                originalStart: new Date(x.original_start),
                canceled: x.canceled,
                newStartsAt: x.new_starts_at ? new Date(x.new_starts_at) : null,
                newEndsAt: x.new_ends_at ? new Date(x.new_ends_at) : null,
              })),
          );
        } catch {
          // Repetição não suportada (ex. importada): mostra só a primeira ocorrência.
          occ = expandOccurrences({ startsAt: new Date(ev.starts_at), endsAt: new Date(ev.ends_at), timezone: ev.timezone }, range);
        }
        for (const o of occ) out.push({ event: ev, ...o });
      }
      return out.sort((a, b) => Number(b.event.all_day) - Number(a.event.all_day) || a.start.getTime() - b.start.getTime());
    },
  });
}

export function useEvent(id: string | null) {
  return useQuery({
    enabled: id !== null,
    queryKey: [...KEY, id],
    queryFn: async (): Promise<CalendarEvent> => {
      const { data, error } = await supabase.from('calendar_events').select(COLUMNS).eq('id', id!).is('deleted_at', null).single();
      if (error) throw error;
      return data as CalendarEvent;
    },
  });
}

function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: KEY });
}

export function useSaveEvent() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string | null; input: EventInput }): Promise<string> => {
      const valid = eventInputSchema.parse(input);
      const { data, error } = id
        ? await supabase.from('calendar_events').update(valid).eq('id', id).select('id').single()
        : await supabase.from('calendar_events').insert(valid).select('id').single();
      if (error) throw error;
      return data.id as string;
    },
    onSuccess: invalidate,
  });
}

/** Apaga o evento inteiro (todas as ocorrências), com exclusão lógica. */
export function useDeleteEvent() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('calendar_events').update({ deleted_at: new Date().toISOString() }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

/** Cancela só uma ocorrência de um evento recorrente. */
export function useCancelOccurrence() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async ({ eventId, originalStart }: { eventId: string; originalStart: Date }) => {
      const { error } = await supabase
        .from('event_exceptions')
        .upsert({ event_id: eventId, original_start: originalStart.toISOString(), canceled: true }, { onConflict: 'event_id,original_start' });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}
