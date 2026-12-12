import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/ui/components';
import { colors, radius } from '@/ui/tokens';

const ORDER = [1, 2, 3, 4, 5, 6, 0]; // seg → dom
const LABEL = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const NAME = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

export function WeekdayPicker({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  return (
    <View style={styles.row}>
      {ORDER.map((d) => {
        const on = value.includes(d);
        return (
          <Pressable
            key={d}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            accessibilityLabel={NAME[d]}
            onPress={() => onChange(on ? value.filter((x) => x !== d) : [...value, d])}
            style={[styles.day, on && styles.on]}
          >
            <Text variant="label" tone={on ? 'default' : 'muted'} style={on ? { color: colors.onPrimary } : undefined}>
              {LABEL[d]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6 },
  day: {
    flex: 1,
    aspectRatio: 1,
    maxWidth: 48,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
  },
  on: { backgroundColor: colors.petrol, borderColor: colors.borderStrong },
});
