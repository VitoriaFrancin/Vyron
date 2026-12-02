import { StyleSheet, View } from 'react-native';

import { Chip } from '@/ui/components';
import { space } from '@/ui/tokens';

import type { Category } from './api';

/** Categoria principal e, se houver, subcategoria. `value` é o id escolhido (principal ou sub). */
export function CategoryPicker({ categories, kind, value, onChange }: {
  categories: Category[];
  kind: 'expense' | 'income';
  value: string | null;
  onChange: (id: string | null) => void;
}) {
  const selected = categories.find((c) => c.id === value) ?? null;
  const parentId = selected ? (selected.parent_id ?? selected.id) : null;
  const parents = categories.filter((c) => c.kind === kind && !c.parent_id);
  const subs = parentId ? categories.filter((c) => c.parent_id === parentId) : [];
  return (
    <View style={{ gap: space.sm }}>
      <View style={styles.chips}>
        {parents.map((c) => (
          <Chip key={c.id} label={c.name} selected={parentId === c.id} onPress={() => onChange(parentId === c.id ? null : c.id)} />
        ))}
      </View>
      {subs.length ? (
        <View style={styles.chips}>
          {subs.map((c) => (
            <Chip key={c.id} label={c.name} tone="accent" selected={value === c.id} onPress={() => onChange(value === c.id ? parentId : c.id)} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

export const moneyInput = (cents: number) => (cents < 0 ? '-' : '') + new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Math.abs(cents) / 100);

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
