import { Pressable, StyleSheet, View } from 'react-native';

import { colors, radius, space } from '@/ui/tokens';

import { Text } from './Text';

export type WeekDay = { key: string; weekday: string; day: number; done?: boolean };

/** Faixa de dias em pílulas verticais; o selecionado ganha borda petróleo com brilho. */
export function WeekStrip({ days, selected, onSelect }: { days: WeekDay[]; selected: string; onSelect: (key: string) => void }) {
  return (
    <View style={styles.row}>
      {days.map((d) => {
        const active = d.key === selected;
        return (
          <Pressable
            key={d.key}
            onPress={() => onSelect(d.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[styles.day, active && styles.active]}
          >
            <Text variant="caption" tone={active ? 'default' : 'muted'}>
              {d.weekday}
            </Text>
            <Text variant="label">{d.day}</Text>
            <View style={[styles.dot, d.done && { backgroundColor: colors.petrolLight }]} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6, justifyContent: 'space-between' },
  day: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
    paddingVertical: space.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
  },
  active: { borderColor: colors.accent, backgroundColor: colors.petrolDeep, boxShadow: '0px 0px 16px rgba(43,196,216,0.3)' },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: 'transparent' },
});
