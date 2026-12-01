import { toLocal } from '@vyron/core';
import { router } from 'expo-router';
import { MapPin, Repeat } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/ui/components';
import { colors, radius, space } from '@/ui/tokens';

import type { Occurrence } from './events';

const hhmm = (d: Date, tz: string) => {
  const l = toLocal(d, tz);
  return `${String(l.hour).padStart(2, '0')}:${String(l.minute).padStart(2, '0')}`;
};

export function EventRow({ occ, tz }: { occ: Occurrence; tz: string }) {
  const e = occ.event;
  const imported = e.feed_id !== null;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/evento/[id]', params: { id: e.id, occ: occ.originalStart.toISOString() } })}
      style={styles.row}
    >
      <View style={[styles.bar, imported && { backgroundColor: colors.textMuted }]} />
      <View style={styles.time}>
        {e.all_day ? (
          <Text variant="caption" tone="petrol">
            Dia inteiro
          </Text>
        ) : (
          <>
            <Text variant="label">{hhmm(occ.start, tz)}</Text>
            <Text variant="caption" tone="muted">
              {hhmm(occ.end, tz)}
            </Text>
          </>
        )}
      </View>
      <View style={styles.body}>
        <Text numberOfLines={2}>{e.title}</Text>
        <View style={styles.meta}>
          {e.location ? (
            <View style={styles.metaItem}>
              <MapPin color={colors.textMuted} size={12} />
              <Text variant="caption" tone="muted" numberOfLines={1}>
                {e.location}
              </Text>
            </View>
          ) : null}
          {e.rrule ? <Repeat color={colors.textMuted} size={12} /> : null}
          {imported ? (
            <Text variant="caption" tone="faint">
              Google
            </Text>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    backgroundColor: colors.surface1,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  bar: { width: 3, alignSelf: 'stretch', borderRadius: 2, backgroundColor: colors.petrolLight },
  time: { width: 64, gap: 2 },
  body: { flex: 1, gap: 2 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
});
