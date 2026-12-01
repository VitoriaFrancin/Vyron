import { displayNameSchema } from '@vyron/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

export type Profile = { id: string; display_name: string | null; timezone: string; locale: string };

export function useProfile() {
  return useQuery({
    queryKey: ['profile'],
    queryFn: async (): Promise<Profile> => {
      const { data, error } = await supabase.from('profiles').select('id, display_name, timezone, locale').single();
      if (error) throw error;
      return data;
    },
  });
}

export function useUpdateDisplayName() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) => {
      const displayName = displayNameSchema.parse(name);
      const { error } = await supabase.from('profiles').update({ display_name: displayName }).eq('id', id);
      if (error) throw error;
      return displayName;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['profile'] }),
  });
}
