import { addDays, type CivilDate, civilToIso, weekday } from '@vyron/core';
import { useEffect, useRef } from 'react';
import { ScrollView, type ScrollViewInstance, StyleSheet, View } from 'react-native';

import { Text } from '@/ui/components';
import { isDark } from '@/ui/theme';
import { colors, space } from '@/ui/tokens';

const CELL = 11;
const GAP = 3;
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

function shade(v: number | null | undefined) {
  if (v === null || v === undefined) return colors.surface2;
  if (v === 0) return colors.surface3;
  if (v < 0.5) return isDark ? '#0B4A57' : '#A9DDE3';
  if (v < 1) return colors.primary;
  return colors.accent;
}

/** Mapa de calor das últimas 53 semanas (colunas = semanas, seg→dom). Rola até hoje. */
export function Heatmap({ values, today }: { values: Map<string, number | null>; today: CivilDate }) {
  const scroll = useRef<ScrollViewInstance>(null);
  const lastMonday = addDays(today, -((weekday(today) + 6) % 7));
  const firstMonday = addDays(lastMonday, -52 * 7);
  const weeks = Array.from({ length: 53 }, (_, w) => addDays(firstMonday, w * 7));
  const todayIso = civilToIso(today);

  useEffect(() => {
    setTimeout(() => scroll.current?.scrollToEnd({ animated: false }), 0);
  }, []);

  return (
    <View style={{ gap: space.sm }}>
      <ScrollView ref={scroll} horizontal showsHorizontalScrollIndicator={false}>
        <View style={{ gap: 4 }}>
          <View style={[styles.months, { width: weeks.length * (CELL + GAP) }]}>
            {weeks.map((w, i) =>
              w.day <= 7 ? (
                <Text key={i} variant="caption" tone="faint" numberOfLines={1} style={[styles.month, { left: i * (CELL + GAP) }]}>
                  {MONTHS[w.month - 1]}
                </Text>
              ) : null,
            )}
          </View>
          <View style={styles.grid}>
            {weeks.map((w, i) => (
              <View key={i} style={{ gap: GAP }}>
                {Array.from({ length: 7 }, (_, d) => {
                  const day = addDays(w, d);
                  const iso = civilToIso(day);
                  const future = iso > todayIso;
                  return <View key={d} style={[styles.cell, { backgroundColor: future ? 'transparent' : shade(values.get(iso)) }]} />;
                })}
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
      <View style={styles.legend}>
        <Text variant="caption" tone="faint">
          menos
        </Text>
        {[0, 0.3, 0.7, 1].map((v) => (
          <View key={v} style={[styles.cell, { backgroundColor: shade(v) }]} />
        ))}
        <Text variant="caption" tone="faint">
          mais
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', gap: GAP },
  cell: { width: CELL, height: CELL, borderRadius: 3 },
  months: { height: 14, position: 'relative' },
  month: { position: 'absolute', top: 0, width: 32, fontSize: 10 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 4, justifyContent: 'flex-end' },
});
