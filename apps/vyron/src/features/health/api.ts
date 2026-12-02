import { type MedicationInput } from '@vyron/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

export const HEALTH_CONSENT_VERSION = '1';

export type Medication = {
  id: string;
  name: string;
  dose: string;
  units_per_dose: number;
  times: string[];
  weekdays: number[] | null;
  start_date: string;
  end_date: string | null;
  stock_units: number | null;
  refill_days: number;
};
export type Dose = { medication_id: string; scheduled_at: string; status: 'pending' | 'taken' | 'skipped' };

const MED_COLS = 'id, name, dose, units_per_dose, times, weekdays, start_date, end_date, stock_units, refill_days';
const norm = (m: Medication): Medication => ({ ...m, units_per_dose: Number(m.units_per_dose), stock_units: m.stock_units === null ? null : Number(m.stock_units) });

/** Consentimento vigente para dados de saúde (último registro). */
export function useHealthConsent() {
  return useQuery({
    queryKey: ['health', 'consent'],
    queryFn: async (): Promise<boolean> => {
      const { data, error } = await supabase
        .from('consents')
        .select('granted')
        .eq('kind', 'health_data')
        .order('created_at', { ascending: false })
        .order('granted', { ascending: true }) // empate: revogação vence
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data?.granted === true;
    },
  });
}

export function useSetHealthConsent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (granted: boolean) => {
      const { error } = await supabase.from('consents').insert({ kind: 'health_data', version: HEALTH_CONSENT_VERSION, granted });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['health'] }),
  });
}

export function useMedications() {
  return useQuery({
    queryKey: ['health', 'meds'],
    queryFn: async (): Promise<Medication[]> => {
      const { data, error } = await supabase.from('medications').select(MED_COLS).is('archived_at', null).order('created_at');
      if (error) throw error;
      return (data as Medication[]).map(norm);
    },
  });
}

export function useMedication(id: string | null) {
  return useQuery({
    enabled: id !== null,
    queryKey: ['health', 'meds', id],
    queryFn: async (): Promise<Medication> => {
      const { data, error } = await supabase.from('medications').select(MED_COLS).eq('id', id!).single();
      if (error) throw error;
      return norm(data as Medication);
    },
  });
}

export function useDoses(fromIso: string, toIso: string) {
  return useQuery({
    queryKey: ['health', 'doses', fromIso, toIso],
    queryFn: async (): Promise<Dose[]> => {
      const { data, error } = await supabase.from('medication_doses').select('medication_id, scheduled_at, status').gte('scheduled_at', fromIso).lte('scheduled_at', toIso);
      if (error) throw error;
      return data as Dose[];
    },
    refetchInterval: 60_000, // marcações feitas pela notificação aparecem sem recarregar
  });
}

export const sameInstant = (a: string, b: string) => new Date(a).getTime() === new Date(b).getTime();

export function useMarkDose() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (p: { medicationId: string; scheduledAt: string; status: Dose['status'] }) => {
      const { error } = await supabase.rpc('mark_dose', { p_medication_id: p.medicationId, p_scheduled_at: p.scheduledAt, p_status: p.status });
      if (error) throw error;
    },
    onMutate: async (p) => {
      await qc.cancelQueries({ queryKey: ['health', 'doses'] });
      const snapshots = qc.getQueriesData<Dose[]>({ queryKey: ['health', 'doses'] });
      for (const [key, rows] of snapshots) {
        if (!rows) continue;
        const rest = rows.filter((r) => !(r.medication_id === p.medicationId && sameInstant(r.scheduled_at, p.scheduledAt)));
        qc.setQueryData(key, [...rest, { medication_id: p.medicationId, scheduled_at: p.scheduledAt, status: p.status }]);
      }
      return { snapshots };
    },
    onError: (_e, _p, ctx) => ctx?.snapshots.forEach(([key, rows]) => qc.setQueryData(key, rows)),
    onSettled: () => qc.invalidateQueries({ queryKey: ['health'] }),
  });
}

export function useSaveMedication() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string | null; input: MedicationInput }) => {
      const q = id ? supabase.from('medications').update(input).eq('id', id) : supabase.from('medications').insert(input);
      const { data, error } = await q.select('id').single();
      if (error) throw error;
      return data as { id: string };
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['health'] }),
  });
}

/** Exclui de vez o remédio e o histórico de doses (direito de eliminação, LGPD). */
export function useDeleteMedication() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('medications').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['health'] }),
  });
}

/** Soma unidades ao estoque (comprou mais). */
export function useAddStock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ med, units }: { med: Medication; units: number }) => {
      const { error } = await supabase
        .from('medications')
        .update({ stock_units: (med.stock_units ?? 0) + units })
        .eq('id', med.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['health'] }),
  });
}
