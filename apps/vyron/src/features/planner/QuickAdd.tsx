import { Plus } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { TextInput } from '@/ui/components/TextInput';

import { Text } from '@/ui/components';
import { colors, fonts, fontSize, radius, space } from '@/ui/tokens';

import { useCreateTask } from './api';

/** Campo "Nova tarefa…" que cria a tarefa já com a data do dia selecionado. */
export function QuickAdd({ dueDate, placeholder }: { dueDate: string | null; placeholder: string }) {
  const [title, setTitle] = useState('');
  const create = useCreateTask();
  const valid = title.trim().length > 0 && title.trim().length <= 200;

  function submit() {
    if (!valid || create.isPending) return;
    create.mutate({ title, due_date: dueDate, priority: 0 }, { onSuccess: () => setTitle('') });
  }

  return (
    <View style={{ gap: space.xs }}>
      <View style={styles.bar}>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder={placeholder}
          placeholderTextColor={colors.textFaint}
          selectionColor={colors.accent}
          onSubmitEditing={submit}
          returnKeyType="done"
          maxLength={200}
          style={styles.input}
          accessibilityLabel="Nova tarefa"
        />
        <Pressable accessibilityRole="button" accessibilityLabel="Adicionar tarefa" disabled={!valid} onPress={submit} style={[styles.add, !valid && { opacity: 0.4 }]}>
          {create.isPending ? <ActivityIndicator color={colors.text} /> : <Plus color={colors.text} size={20} />}
        </Pressable>
      </View>
      {create.isError ? (
        <Text variant="caption" tone="danger">
          Não foi possível salvar. Verifique a conexão.
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface2,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingLeft: space.lg,
    padding: 6,
    gap: space.sm,
  },
  input: { flex: 1, color: colors.text, fontFamily: fonts.regular, fontSize: fontSize.md, minHeight: 44 },
  add: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.petrol, alignItems: 'center', justifyContent: 'center' },
});
