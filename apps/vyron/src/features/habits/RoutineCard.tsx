import { router } from 'expo-router';
import { Bell, Check, Pencil } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card, Text } from '@/ui/components';
import { colors, space } from '@/ui/tokens';

import { type Routine, useToggleRoutineItem } from './api';

export function RoutineCard({ routine, date, doneItems }: { routine: Routine; date: string; doneItems: Set<string> }) {
  const toggle = useToggleRoutineItem();
  const done = routine.routine_items.filter((i) => doneItems.has(i.id)).length;
  const total = routine.routine_items.length;

  return (
    <Card
      highlight={total > 0 && done === total}
      title={`${routine.name}${routine.start_time ? ` · ${routine.start_time.slice(0, 5)}` : ''}`}
      right={
        <View style={styles.right}>
          {routine.reminder ? <Bell color={colors.textMuted} size={14} /> : null}
          <Text variant="caption" tone={done === total && total > 0 ? 'success' : 'muted'}>
            {done}/{total}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel={`Editar ${routine.name}`} hitSlop={8} onPress={() => router.push(`/rotina/${routine.id}`)}>
            <Pencil color={colors.textMuted} size={16} />
          </Pressable>
        </View>
      }
    >
      {total === 0 ? (
        <Text variant="label" tone="faint">
          Sem passos. Toque no lápis para adicionar.
        </Text>
      ) : null}
      {routine.routine_items.map((item) => {
        const on = doneItems.has(item.id);
        return (
          <Pressable
            key={item.id}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            onPress={() => toggle.mutate({ itemId: item.id, date, done: !on })}
            style={styles.item}
          >
            <View style={[styles.box, on && styles.boxOn]}>{on ? <Check color={colors.bg} size={12} strokeWidth={3} /> : null}</View>
            <Text tone={on ? 'faint' : 'default'} style={on ? styles.strike : undefined}>
              {item.title}
            </Text>
          </Pressable>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  right: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 6 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: colors.petrolLight, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: colors.petrolLight },
  strike: { textDecorationLine: 'line-through' },
});
