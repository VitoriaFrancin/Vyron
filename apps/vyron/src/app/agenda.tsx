import { addDays, civilFromIso, civilToIso, daysInMonth, monthRange, today as todayIn, toLocal } from '@vyron/core';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTasks } from '@/features/planner/api';
import { GoogleCalendarCard } from '@/features/planner/GoogleCalendarCard';
import { useOccurrences } from '@/features/planner/events';
import { useProfile } from '@/features/profile/useProfile';
import { Button, Screen, Text } from '@/ui/components';
import { colors, radius, space } from '@/ui/tokens';

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const WEEK = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];

/** Visão do mês: grade seg–dom com marcadores de compromissos e tarefas. Tocar abre o dia. */
export default function AgendaScreen() {
  const params = useLocalSearchParams<{ date?: string }>();
  const tz = useProfile().data?.timezone ?? 'America/Sao_Paulo';
  const todayIso = civilToIso(todayIn(tz));
  const start = civilFromIso(params.date ?? todayIso);
  const [cursor, setCursor] = useState({ year: start.year, month: start.month });
  const first = { ...cursor, day: 1 };
  const occ = useOccurrences(monthRange(first, tz));
  const tasks = useTasks();

  const marks = useMemo(() => {
    const m = new Map<string, { events: number; tasks: number }>();
    const bump = (k: string, f: 'events' | 'tasks') => m.set(k, { events: 0, tasks: 0, ...m.get(k), [f]: (m.get(k)?.[f] ?? 0) + 1 });
    for (const o of occ.data ?? []) bump(civilToIso(toLocal(o.start, tz)), 'events');
    for (const t of tasks.data ?? []) if (t.due_date && !t.parent_task_id && (t.status === 'todo' || t.status === 'doing')) bump(t.due_date, 'tasks');
    return m;
  }, [occ.data, tasks.data, tz]);

  const lead = (new Date(Date.UTC(cursor.year, cursor.month - 1, 1)).getUTCDay() + 6) % 7;
  const total = daysInMonth(cursor.year, cursor.month);
  const cells = Array.from({ length: Math.ceil((lead + total) / 7) * 7 }, (_, i) => (i < lead || i >= lead + total ? null : addDays(first, i - lead)));
  const shift = (n: number) => {
    const m0 = cursor.month - 1 + n;
    setCursor({ year: cursor.year + Math.floor(m0 / 12), month: ((m0 % 12) + 12) % 12 + 1 });
  };

  return (
    <Screen title="Agenda" subtitle={`${MONTHS[cursor.month - 1]} de ${cursor.year}`}>
      <View style={styles.nav}>
        <Pressable accessibilityRole="button" accessibilityLabel="Mês anterior" onPress={() => shift(-1)} style={styles.navBtn}>
          <ChevronLeft color={colors.text} size={20} />
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => setCursor({ year: todayIn(tz).year, month: todayIn(tz).month })}>
          <Text variant="label" tone="accent">
            Hoje
          </Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Próximo mês" onPress={() => shift(1)} style={styles.navBtn}>
          <ChevronRight color={colors.text} size={20} />
        </Pressable>
      </View>
      <View style={styles.grid}>
        {WEEK.map((w, i) => (
          <View key={`h${i}`} style={styles.cell}>
            <Text variant="caption" tone="muted">
              {w}
            </Text>
          </View>
        ))}
        {cells.map((d, i) => {
          if (!d) return <View key={`e${i}`} style={styles.cell} />;
          const iso = civilToIso(d);
          const mk = marks.get(iso);
          const isToday = iso === todayIso;
          return (
            <Pressable
              key={iso}
              accessibilityRole="button"
              accessibilityLabel={`${d.day}: ${mk?.events ?? 0} compromissos, ${mk?.tasks ?? 0} tarefas`}
              onPress={() => router.navigate({ pathname: '/dia', params: { date: iso } })}
              style={[styles.cell, styles.day, isToday && styles.today]}
            >
              <Text variant="label" tone={isToday ? 'accent' : 'default'}>
                {d.day}
              </Text>
              <View style={styles.dots}>
                {mk?.events ? <View style={[styles.dot, { backgroundColor: colors.petrolLight }]} /> : null}
                {mk?.tasks ? <View style={[styles.dot, { backgroundColor: colors.warning }]} /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.legend}>
        <View style={[styles.dot, { backgroundColor: colors.petrolLight }]} />
        <Text variant="caption" tone="muted">
          compromissos
        </Text>
        <View style={[styles.dot, { backgroundColor: colors.warning, marginLeft: space.md }]} />
        <Text variant="caption" tone="muted">
          tarefas
        </Text>
      </View>
      {occ.isError ? <Text tone="danger">Não foi possível carregar a agenda.</Text> : null}
      <GoogleCalendarCard />
      <Button label="Voltar" variant="secondary" icon={ArrowLeft} onPress={() => (router.canGoBack() ? router.back() : router.replace('/dia'))} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  navBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, aspectRatio: 1, alignItems: 'center', justifyContent: 'center', padding: 2 },
  day: { borderRadius: radius.md, gap: 4 },
  today: { backgroundColor: colors.petrolDeep, borderWidth: 1, borderColor: colors.borderStrong },
  dots: { flexDirection: 'row', gap: 3, height: 6 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: space.xs, justifyContent: 'center' },
});
