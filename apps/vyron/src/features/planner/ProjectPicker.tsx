import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Chip, Text, TextField } from '@/ui/components';
import { space } from '@/ui/tokens';

import { PROJECT_COLORS, useCreateProject, useProjects } from './projects';

/** Escolha do projeto da tarefa, com criação rápida de projeto novo. */
export function ProjectPicker({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const projects = useProjects();
  const create = useCreateProject();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');

  function submit() {
    if (!name.trim()) return;
    create.mutate(
      { name, color: 'petrol' },
      {
        onSuccess: (p) => {
          onChange(p.id);
          setName('');
          setAdding(false);
        },
      },
    );
  }

  return (
    <View style={{ gap: space.sm }}>
      <View style={styles.header}>
        <Text variant="label" tone="muted">
          Projeto
        </Text>
        <Pressable accessibilityRole="link" onPress={() => router.push('/projetos')}>
          <Text variant="caption" tone="accent">
            Gerenciar
          </Text>
        </Pressable>
      </View>
      <View style={styles.chips}>
        <Chip label="Nenhum" selected={value === null} onPress={() => onChange(null)} />
        {projects.data?.map((p) => (
          <Chip key={p.id} label={`● ${p.name}`} selected={value === p.id} onPress={() => onChange(p.id)} />
        ))}
        {!adding ? <Chip label="+ Novo" tone="accent" onPress={() => setAdding(true)} /> : null}
      </View>
      {adding ? (
        <TextField
          label="Nome do novo projeto"
          value={name}
          onChangeText={setName}
          onSubmitEditing={submit}
          returnKeyType="done"
          maxLength={80}
          autoFocus
          error={create.isError ? 'Não foi possível criar o projeto.' : null}
        />
      ) : null}
    </View>
  );
}

export function projectColor(color: string | undefined) {
  return PROJECT_COLORS[(color ?? 'gray') as keyof typeof PROJECT_COLORS] ?? PROJECT_COLORS.gray;
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
