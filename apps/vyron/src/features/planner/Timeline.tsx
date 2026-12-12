import { router } from 'expo-router';
import { Check, Dumbbell, type LucideIcon, Pill, Repeat, CalendarDays, CircleCheck } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/ui/components';
import { haptic } from '@/ui/haptics';
import { colors, radius, space } from '@/ui/tokens';

export type TimelineItem = {
  key: string;
  time: string | null; // "HH:MM"; null = dia inteiro
  endTime?: string | null;
  kind: 'event' | 'task' | 'routine' | 'dose' | 'workout';
  title: string;
  subtitle?: string | null;
  done?: boolean;
  href: string;
  onToggle?: () => void; // tarefas: marcar como feita direto na linha do tempo
};

const KIND: Record<TimelineItem['kind'], { icon: LucideIcon; color: string }> = {
  event: { icon: CalendarDays, color: colors.accent },
  task: { icon: CircleCheck, color: colors.petrolLight },
  routine: { icon: Repeat, color: '#9CC3E6' },
  dose: { icon: Pill, color: '#E08AA6' },
  workout: { icon: Dumbbell, color: '#7CC48A' },
};

/** O dia em ordem de horário: compromissos, tarefas com hora, rotinas, remédios e treino, com a marca de "agora". */
export function Timeline({ items, nowTime }: { items: TimelineItem[]; nowTime: string | null }) {
  const allDay = items.filter((i) => !i.time);
  const timed = items.filter((i) => i.time).sort((a, b) => a.time!.localeCompare(b.time!));
  let nowPlaced = nowTime === null;
  return (
    <View style={styles.wrap}>
      {allDay.map((i) => (
        <Row key={i.key} item={i} />
      ))}
      {timed.map((i) => {
        const showNow = !nowPlaced && nowTime !== null && i.time! > nowTime;
        if (showNow) nowPlaced = true;
        return (
          <View key={i.key}>
            {showNow ? <NowLine time={nowTime!} /> : null}
            <Row item={i} past={nowTime !== null && (i.endTime ?? i.time)! < nowTime} />
          </View>
        );
      })}
      {!nowPlaced && nowTime ? <NowLine time={nowTime} /> : null}
    </View>
  );
}

function NowLine({ time }: { time: string }) {
  return (
    <View style={styles.now} accessibilityLabel={`Agora, ${time}`}>
      <Text variant="caption" tone="accent" style={[styles.timeCol, { paddingTop: 0 }]}>
        {time}
      </Text>
      <View style={styles.nowDot} />
      <View style={styles.nowLine} />
    </View>
  );
}

function Row({ item, past = false }: { item: TimelineItem; past?: boolean }) {
  const k = KIND[item.kind];
  return (
    <View style={[styles.row, (past || item.done) && { opacity: 0.55 }]}>
      <Text variant="label" tone={item.time ? 'default' : 'muted'} style={styles.timeCol}>
        {item.time ?? 'dia'}
      </Text>
      <View style={[styles.rail, { backgroundColor: k.color }]} />
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          haptic.tap();
          router.push(item.href as never);
        }}
        style={({ pressed }) => [styles.card, pressed && { opacity: 0.75 }]}
      >
        <k.icon color={k.color} size={16} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={item.done ? { textDecorationLine: 'line-through' } : undefined}>
            {item.title}
          </Text>
          {item.subtitle ? (
            <Text variant="caption" tone="faint" numberOfLines={1}>
              {item.subtitle}
            </Text>
          ) : null}
        </View>
        {item.onToggle ? (
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: Boolean(item.done) }}
            accessibilityLabel={item.done ? `Reabrir ${item.title}` : `Concluir ${item.title}`}
            onPress={item.onToggle}
            hitSlop={10}
            style={[styles.check, item.done && styles.checkOn]}
          >
            {item.done ? <Check color={colors.bg} size={13} strokeWidth={3} /> : null}
          </Pressable>
        ) : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'stretch', gap: space.sm, minHeight: 52 },
  timeCol: { width: 44, paddingTop: 14, textAlign: 'right' },
  rail: { width: 3, borderRadius: 2, marginVertical: 4 },
  card: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.md,
    backgroundColor: colors.surface1,
    borderWidth: 1,
    borderColor: colors.border,
  },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: colors.petrolLight, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: colors.petrolLight },
  now: { flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 20 },
  nowDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.accent, marginLeft: -3 },
  nowLine: { flex: 1, height: 1, backgroundColor: colors.accent, opacity: 0.6 },
});
