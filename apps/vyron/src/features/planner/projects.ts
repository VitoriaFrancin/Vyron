import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { supabase } from '@/lib/supabase';
import { colors } from '@/ui/tokens';

export const PROJECT_COLORS = {
  petrol: colors.petrolLight,
  cyan: colors.accent,
  green: colors.success,
  amber: colors.warning,
  red: colors.danger,
  violet: '#A78BFA',
  gray: colors.textMuted,
} as const;
export type ProjectColor = keyof typeof PROJECT_COLORS;

export type Project = { id: string; name: string; color: ProjectColor; archived_at: string | null };

const nameSchema = z.string().trim().min(1, 'Informe um nome').max(80, 'Nome muito longo');
const KEY = ['projects'] as const;

export function useProjects() {
  return useQuery({
    queryKey: KEY,
    queryFn: async (): Promise<Project[]> => {
      const { data, error } = await supabase.from('projects').select('id, name, color, archived_at').is('archived_at', null).order('name');
      if (error) throw error;
      return data as Project[];
    },
  });
}

export function useCreateProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ name, color }: { name: string; color: ProjectColor }): Promise<Project> => {
      const { data, error } = await supabase
        .from('projects')
        .insert({ name: nameSchema.parse(name), color })
        .select('id, name, color, archived_at')
        .single();
      if (error) throw error;
      return data as Project;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

/** Arquivar mantém as tarefas e o histórico; o projeto só some das listas. */
export function useArchiveProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('projects').update({ archived_at: new Date().toISOString() }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export { nameSchema as projectNameSchema };
