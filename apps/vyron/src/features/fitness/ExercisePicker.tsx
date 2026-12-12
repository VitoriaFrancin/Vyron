import { exerciseInputSchema, MUSCLE_GROUPS } from '@vyron/core';
import { Plus, Search } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { TextInput } from '@/ui/components/TextInput';

import { Button, Card, Chip, Text } from '@/ui/components';
import { colors, fonts, fontSize, radius, space } from '@/ui/tokens';

import { type Exercise, useCreateExercise, useExercises } from './api';

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Biblioteca de exercícios com busca, filtro por grupo e criação de exercício próprio. */
export function ExercisePicker({ onPick, onClose }: { onPick: (e: Exercise) => void; onClose: () => void }) {
  const exercises = useExercises();
  const create = useCreateExercise();
  const [q, setQ] = useState('');
  const [group, setGroup] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const list = (exercises.data ?? []).filter((e) => (!group || e.muscle_group === group) && (!q || norm(e.name).includes(norm(q))));
  const newGroup = group ?? 'Outros';
  const parsed = exerciseInputSchema.safeParse({ name: q, muscle_group: newGroup, kind: newGroup === 'Cardio' ? 'cardio' : 'strength' });

  return (
    <Card title="Adicionar exercício" highlight>
      <View style={styles.search}>
        <Search color={colors.textFaint} size={16} />
        <TextInput
          accessibilityLabel="Buscar exercício"
          value={q}
          onChangeText={setQ}
          placeholder="Buscar (ex.: supino, corrida)"
          placeholderTextColor={colors.textFaint}
          style={styles.input}
          autoFocus
        />
      </View>
      <View style={styles.chips}>
        {MUSCLE_GROUPS.map((g) => (
          <Chip key={g} label={g} selected={group === g} onPress={() => setGroup(group === g ? null : g)} />
        ))}
      </View>
      <View style={{ maxHeight: 320 }}>
        {list.slice(0, 40).map((e) => (
          <Pressable key={e.id} accessibilityRole="button" onPress={() => onPick(e)} style={styles.item}>
            <Text style={{ flex: 1 }}>{e.name}</Text>
            <Text variant="caption" tone="faint">
              {e.muscle_group}
              {e.user_id ? ' · seu' : ''}
            </Text>
          </Pressable>
        ))}
        {exercises.data && list.length === 0 ? <Text tone="muted">Nada encontrado.</Text> : null}
      </View>
      {q.trim() && !list.some((e) => norm(e.name) === norm(q.trim())) ? (
        creating ? (
          <Text variant="caption" tone="muted">
            Criando…
          </Text>
        ) : (
          <Button
            label={`Criar "${q.trim()}" em ${newGroup}`}
            variant="secondary"
            compact
            icon={Plus}
            disabled={!parsed.success}
            onPress={() => {
              if (!parsed.success) return;
              setCreating(true);
              create.mutate(parsed.data, {
                onSuccess: ({ id }) => onPick({ id, user_id: 'me', demo: null, ...parsed.data }),
                onSettled: () => setCreating(false),
              });
            }}
          />
        )
      ) : null}
      {create.isError ? <Text tone="danger">Não foi possível criar (talvez já exista com esse nome).</Text> : null}
      <Button label="Fechar" variant="ghost" compact onPress={onClose} />
    </Card>
  );
}

const styles = StyleSheet.create({
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.surface2,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: space.md,
  },
  input: { flex: 1, color: colors.text, fontFamily: fonts.regular, fontSize: fontSize.md, paddingVertical: space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border },
});
