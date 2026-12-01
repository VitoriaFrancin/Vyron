import { router } from 'expo-router';
import { Archive, ArrowLeft } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, View } from 'react-native';

import { useTasks } from '@/features/planner/api';
import { PROJECT_COLORS, type ProjectColor, projectNameSchema, useArchiveProject, useCreateProject, useProjects } from '@/features/planner/projects';
import { Button, Card, Screen, Text, TextField } from '@/ui/components';
import { colors, radius, space } from '@/ui/tokens';

export default function ProjetosScreen() {
  const projects = useProjects();
  const tasks = useTasks();
  const create = useCreateProject();
  const archive = useArchiveProject();
  const [name, setName] = useState('');
  const [color, setColor] = useState<ProjectColor>('petrol');
  const valid = projectNameSchema.safeParse(name).success;

  function confirmArchive(id: string, label: string) {
    const go = () => archive.mutate(id);
    if (Platform.OS === 'web') {
      if (window.confirm(`Arquivar "${label}"? As tarefas continuam existindo, sem projeto visível.`)) go();
    } else {
      Alert.alert('Arquivar projeto', `Arquivar "${label}"? As tarefas continuam existindo.`, [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Arquivar', style: 'destructive', onPress: go },
      ]);
    }
  }

  return (
    <Screen title="Projetos">
      <Card title="Novo projeto">
        <TextField label="Nome" value={name} onChangeText={setName} maxLength={80} />
        <View style={styles.colors}>
          {(Object.keys(PROJECT_COLORS) as ProjectColor[]).map((c) => (
            <Pressable
              key={c}
              accessibilityRole="radio"
              accessibilityState={{ selected: color === c }}
              accessibilityLabel={`Cor ${c}`}
              onPress={() => setColor(c)}
              style={[styles.swatch, { backgroundColor: PROJECT_COLORS[c] }, color === c && styles.swatchOn]}
            />
          ))}
        </View>
        {create.isError ? <Text tone="danger">Não foi possível criar.</Text> : null}
        <Button label="Criar projeto" disabled={!valid} loading={create.isPending} onPress={() => create.mutate({ name, color }, { onSuccess: () => setName('') })} />
      </Card>

      {projects.data?.length === 0 ? <Text tone="muted">Nenhum projeto ainda.</Text> : null}
      {projects.data?.map((p) => {
        const open = (tasks.data ?? []).filter((t) => t.project_id === p.id && (t.status === 'todo' || t.status === 'doing')).length;
        return (
          <View key={p.id} style={styles.row}>
            <View style={[styles.dot, { backgroundColor: PROJECT_COLORS[p.color] ?? colors.textMuted }]} />
            <View style={{ flex: 1 }}>
              <Text>{p.name}</Text>
              <Text variant="caption" tone="muted">
                {open} tarefa{open === 1 ? '' : 's'} aberta{open === 1 ? '' : 's'}
              </Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={`Arquivar ${p.name}`} hitSlop={8} onPress={() => confirmArchive(p.id, p.name)}>
              <Archive color={colors.textMuted} size={20} />
            </Pressable>
          </View>
        );
      })}
      <Button label="Voltar" variant="secondary" icon={ArrowLeft} onPress={() => (router.canGoBack() ? router.back() : router.replace('/dia'))} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  colors: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
  swatch: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: 'transparent' },
  swatchOn: { borderColor: colors.text },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    backgroundColor: colors.surface1,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  dot: { width: 12, height: 12, borderRadius: 6 },
});
