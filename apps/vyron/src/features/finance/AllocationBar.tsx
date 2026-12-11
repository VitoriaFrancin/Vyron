import { type Allocation, formatBRL } from '@vyron/core';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/ui/components';
import { bucketColors, radius, space } from '@/ui/tokens';

/** Barra empilhada: para onde vai o dinheiro do mês (só fatias com valor) + legenda com valores. */
export function AllocationBar({ slices, totalCents, showValues = false }: { slices: Allocation[]; totalCents: number; showValues?: boolean }) {
  const visible = slices.filter((s) => s.cents > 0);
  const base = Math.max(totalCents, visible.reduce((s, x) => s + x.cents, 0), 1);
  return (
    <View style={{ gap: space.md }}>
      <View
        style={styles.bar}
        accessible
        accessibilityLabel={visible.map((s) => `${s.label}: ${formatBRL(s.cents)}`).join(', ')}
      >
        {visible.map((s) => (
          <View
            key={s.key}
            style={{
              flex: s.cents / base,
              backgroundColor: s.key === 'livre' ? 'transparent' : bucketColors[s.key],
              borderWidth: s.key === 'livre' ? 1 : 0,
              borderColor: bucketColors.livre,
              borderRadius: 3,
            }}
          />
        ))}
      </View>
      <View style={styles.legend}>
        {visible.map((s) => (
          <View key={s.key} style={[styles.item, showValues && styles.itemFull]}>
            <View style={[styles.dot, s.key === 'livre' ? styles.dotLivre : { backgroundColor: bucketColors[s.key] }]} />
            <Text variant="caption" tone="muted" style={showValues ? { flex: 1 } : undefined}>
              {s.label}
            </Text>
            {showValues ? (
              <Text variant="caption" tone={s.key === 'livre' ? 'accent' : 'default'}>
                {formatBRL(s.cents)}
              </Text>
            ) : null}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', height: 14, gap: 3, borderRadius: radius.sm, overflow: 'hidden' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.lg, rowGap: 6 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  itemFull: { width: '100%' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotLivre: { borderWidth: 1, borderColor: bucketColors.livre },
});
