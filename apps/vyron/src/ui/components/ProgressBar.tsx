import { StyleSheet, View } from 'react-native';

import { colors, radius } from '@/ui/tokens';

/** Barra de progresso fina. `value` de 0 a 1 (valores acima de 1 ficam cheios). */
export function ProgressBar({ value, color = colors.accent, height = 6, label }: { value: number; color?: string; height?: number; label?: string }) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }}
      style={[styles.track, { height, borderRadius: height }]}
    >
      <View style={{ width: `${pct}%`, height, borderRadius: height, backgroundColor: color }} />
    </View>
  );
}

const styles = StyleSheet.create({ track: { backgroundColor: colors.surface3, overflow: 'hidden', borderRadius: radius.pill } });
