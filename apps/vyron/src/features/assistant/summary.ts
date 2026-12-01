import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

export type DailySummary = { date: string; content: string; source: 'ai' | 'local' };

/** Resumo do dia: gerado no servidor na primeira abertura do dia e reaproveitado depois. */
export function useDailySummary(date: string) {
  return useQuery({
    queryKey: ['daily_summary', date],
    staleTime: 6 * 3600_000,
    retry: 1,
    queryFn: async (): Promise<DailySummary> => {
      const { data, error } = await supabase.functions.invoke<DailySummary>('daily-summary', { method: 'POST' });
      if (error || !data) throw error ?? new Error('sem resumo');
      return data;
    },
  });
}
