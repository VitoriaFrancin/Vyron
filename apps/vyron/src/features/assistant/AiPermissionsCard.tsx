import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { StyleSheet, Switch, View } from 'react-native';

import { supabase } from '@/lib/supabase';
import { Card, Text } from '@/ui/components';
import { colors, space } from '@/ui/tokens';

type Perm = { module: string; can_read: boolean; can_write: boolean };

const MODULES = [
  { key: 'planner', label: 'Planner', detail: 'Tarefas, projetos e agenda', available: true },
  { key: 'routines', label: 'Rotinas e hábitos', detail: 'Ver e marcar hábitos e passos', available: true },
  { key: 'finance', label: 'Finanças', detail: 'Fase 5 · sempre com confirmação', available: false },
  { key: 'medications', label: 'Medicamentos', detail: 'Fase 6 · dado de saúde', available: false },
  { key: 'fitness', label: 'Treinos', detail: 'Fase 7 · dado de saúde', available: false },
  { key: 'nutrition', label: 'Alimentação', detail: 'Fase 8 · dado de saúde', available: false },
  { key: 'goals', label: 'Metas', detail: 'Fase 9', available: false },
] as const;

/** O que o Claude pode ler/alterar, por módulo. Só o app altera (o banco recusa pedidos da IA). */
export function AiPermissionsCard() {
  const qc = useQueryClient();
  const perms = useQuery({
    queryKey: ['ai_permissions'],
    queryFn: async (): Promise<Perm[]> => {
      const { data, error } = await supabase.from('ai_module_permissions').select('module, can_read, can_write');
      if (error) throw error;
      return data as Perm[];
    },
  });
  const save = useMutation({
    mutationFn: async (p: Perm) => {
      const { error } = await supabase.from('ai_module_permissions').upsert(p, { onConflict: 'user_id,module' });
      if (error) throw error;
    },
    onMutate: async (p) => {
      await qc.cancelQueries({ queryKey: ['ai_permissions'] });
      const previous = qc.getQueryData<Perm[]>(['ai_permissions']);
      qc.setQueryData<Perm[]>(['ai_permissions'], (old = []) => [...old.filter((x) => x.module !== p.module), p]);
      return { previous };
    },
    onError: (_e, _p, ctx) => ctx?.previous && qc.setQueryData(['ai_permissions'], ctx.previous),
    onSettled: () => qc.invalidateQueries({ queryKey: ['ai_permissions'] }),
  });

  const get = (m: string) => perms.data?.find((p) => p.module === m) ?? { module: m, can_read: false, can_write: false };

  return (
    <Card title="Permissões do Vyron no Claude">
      <Text variant="label" tone="muted">
        Tudo começa desligado. O Claude só acessa o que você ligar aqui — e não consegue mudar estas chaves.
      </Text>
      {perms.isError ? <Text tone="danger">Não foi possível carregar as permissões.</Text> : null}
      {save.isError ? <Text tone="danger">Não foi possível salvar.</Text> : null}
      {MODULES.map((m) => {
        const p = get(m.key);
        return (
          <View key={m.key} style={[styles.row, !m.available && styles.disabled]}>
            <View style={{ flex: 1 }}>
              <Text>{m.label}</Text>
              <Text variant="caption" tone="muted">
                {m.detail}
              </Text>
            </View>
            <View style={styles.toggle}>
              <Text variant="caption" tone="muted">
                Ler
              </Text>
              <Switch
                accessibilityLabel={`${m.label}: permitir leitura`}
                disabled={!m.available || !perms.data}
                value={p.can_read}
                onValueChange={(v) => save.mutate({ module: m.key, can_read: v, can_write: v ? p.can_write : false })}
                trackColor={{ true: colors.petrol, false: colors.surface3 }}
                thumbColor={p.can_read ? colors.accent : colors.textMuted}
              />
            </View>
            <View style={styles.toggle}>
              <Text variant="caption" tone="muted">
                Alterar
              </Text>
              <Switch
                accessibilityLabel={`${m.label}: permitir criar e alterar`}
                disabled={!m.available || !perms.data || !p.can_read}
                value={p.can_write}
                onValueChange={(v) => save.mutate({ module: m.key, can_read: true, can_write: v })}
                trackColor={{ true: colors.petrol, false: colors.surface3 }}
                thumbColor={p.can_write ? colors.accent : colors.textMuted}
              />
            </View>
          </View>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm },
  disabled: { opacity: 0.45 },
  toggle: { alignItems: 'center', gap: 2 },
});
