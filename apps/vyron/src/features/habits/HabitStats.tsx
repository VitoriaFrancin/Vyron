import { addDays, type CivilDate, civilToIso, consistency, type HabitLike, type HabitLog, monthCalendar, WEEKDAY_SHORT, weekday } from '@vyron/core';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { IconButton, Text } from '@/ui/components';
import { colors, space } from '@/ui/tokens';

import { DayCircle } from './DayCircle';

const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

/** Anel da pontuação (0–100). */
export function ScoreRing({ score, color, size = 96 }: { score: number; color: string; size?: number }) {
  const stroke = 8;
  const r = (size - stroke) / 2;
  const len = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={`Pontuação ${score} de 100`}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.surface3} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${(len * score) / 100} ${len}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <Text variant="heading">{score}</Text>
    </View>
  );
}

/** Calendário do mês com a situação de cada dia; navega entre meses. */
export function MonthCalendar({
  habit,
  logs,
  month,
  today,
  minMonth,
  color,
  onMonth,
  onDay,
}: {
  habit: HabitLike;
  logs: (HabitLog & { note?: string | null })[];
  month: { year: number; month: number };
  today: CivilDate;
  minMonth: { year: number; month: number };
  color: string;
  onMonth: (m: { year: number; month: number }) => void;
  onDay: (date: string) => void;
}) {
  const weeks = monthCalendar(habit, logs, month.year, month.month, today);
  const notes = new Set(logs.filter((l) => l.note).map((l) => l.local_date));
  const key = (m: { year: number; month: number }) => m.year * 12 + m.month;
  const shift = (n: number) => {
    const k = key(month) - 1 + n;
    onMonth({ year: Math.floor(k / 12), month: (k % 12) + 1 });
  };
  return (
    <View style={{ gap: space.sm }}>
      <View style={styles.nav}>
        <IconButton icon={ChevronLeft} label="Mês anterior" onPress={() => shift(-1)} disabled={key(month) <= key(minMonth)} />
        <Text variant="label" style={{ flex: 1, textAlign: 'center' }}>
          {MONTHS[month.month - 1]} {month.year}
        </Text>
        <IconButton icon={ChevronRight} label="Próximo mês" onPress={() => shift(1)} disabled={key(month) >= key(today)} />
      </View>
      <View style={styles.weekRow}>
        {WEEKDAY_SHORT.map((w) => (
          <Text key={w} variant="caption" tone="faint" style={styles.cellText}>
            {w}
          </Text>
        ))}
      </View>
      {weeks.map((week, i) => (
        <View key={i} style={styles.weekRow}>
          {week.map((c, j) =>
            c ? (
              <View key={c.date} style={styles.cell}>
                <DayCircle
                  status={c.status}
                  label={String(c.day)}
                  color={color}
                  size={32}
                  hasNote={notes.has(c.date)}
                  a11yDate={`${c.day} de ${MONTHS[month.month - 1]}`}
                  onPress={() => onDay(c.date)}
                />
              </View>
            ) : (
              <View key={`e${j}`} style={styles.cell} />
            ),
          )}
        </View>
      ))}
    </View>
  );
}

/** Barras semanais: % dos dias programados cumpridos nas últimas `weeks` semanas (domingo a sábado). */
export function WeeklyBars({ habit, logs, today, color, weeks = 12 }: { habit: HabitLike; logs: HabitLog[]; today: CivilDate; color: string; weeks?: number }) {
  const lastSunday = addDays(today, -weekday(today));
  const data = Array.from({ length: weeks }, (_, i) => {
    const start = addDays(lastSunday, -7 * (weeks - 1 - i));
    const c = consistency(habit, logs, start, addDays(start, 6), today);
    return { start, rate: c.scheduled ? c.rate : null };
  });
  const H = 88;
  return (
    <View style={{ gap: space.xs }}>
      <View style={[styles.bars, { height: H }]} accessibilityLabel="Cumprimento por semana">
        {data.map((d) => (
          <View key={civilToIso(d.start)} style={styles.barCol}>
            <View
              style={{
                width: '70%',
                maxWidth: 16,
                height: d.rate === null ? 3 : Math.max(3, d.rate * H),
                borderRadius: 4,
                backgroundColor: d.rate === null ? colors.surface3 : d.rate >= 0.8 ? color : d.rate >= 0.5 ? colors.petrol : colors.textFaint,
              }}
            />
          </View>
        ))}
      </View>
      <View style={styles.bars}>
        {data.map((d, i) => (
          <Text key={civilToIso(d.start)} variant="caption" tone="faint" style={styles.barLabel}>
            {i === weeks - 1 ? 'esta' : i % 3 === 2 ? `${d.start.day}/${d.start.month}` : ''}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: 'row', alignItems: 'center' },
  weekRow: { flexDirection: 'row' },
  cell: { flex: 1, alignItems: 'center', paddingVertical: 2 },
  cellText: { flex: 1, textAlign: 'center', fontSize: 11 },
  bars: { flexDirection: 'row', alignItems: 'flex-end' },
  barCol: { flex: 1, alignItems: 'center' },
  barLabel: { flex: 1, textAlign: 'center', fontSize: 10 },
});
