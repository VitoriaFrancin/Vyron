import { addDays, bestStreak, civilToIso, consistency, currentStreak, habitInputSchema, habitScore, today as todayIn } from '@vyron/core';
import { router, useLocalSearchParams } from 'expo-router';
import { Archive } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Switch, View } from 'react-native';

import { useArchiveHabit, useHabit, useHabitLogs, useSaveHabit } from '@/features/habits/api';
import { DaySheet, dayTitle } from '@/features/habits/DaySheet';
import { MonthCalendar, ScoreRing, WeeklyBars } from '@/features/habits/HabitStats';
import { alpha, HABIT_COLORS, HABIT_ICONS, habitStyle } from '@/features/habits/style';
import { WeekdayPicker } from '@/features/habits/WeekdayPicker';
import { TimeField } from '@/features/planner/DateTimeFields';
import { syncReminder } from '@/features/planner/reminders';
import { useProfile } from '@/features/profile/useProfile';
import { BigNumber, Button, Card, Chip, Screen, Text, TextField, SkeletonCard, useToast } from '@/ui/components';
import { colors, radius, space } from '@/ui/tokens';

export default function HabitoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'novo';
  const tz = useProfile().data?.timezone ?? 'America/Sao_Paulo';
  const today = todayIn(tz);
  const habit = useHabit(isNew ? null : id);
  const logs = useHabitLogs(civilToIso(addDays(today, -371)), civilToIso(today), isNew ? '__none__' : id);
  const save = useSaveHabit();
  const archive = useArchiveHabit();

  const [name, setName] = useState('');
  const [kind, setKind] = useState<'boolean' | 'quantity'>('boolean');
  const [target, setTarget] = useState('1');
  const [unit, setUnit] = useState('');
  const [everyDay, setEveryDay] = useState(true);
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [reminderOn, setReminderOn] = useState(false);
  const [reminderTime, setReminderTime] = useState<string | null>('08:00');
  const [icon, setIcon] = useState('target');
  const [color, setColor] = useState('teal');
  const [month, setMonth] = useState({ year: today.year, month: today.month });
  const [openDay, setOpenDay] = useState<string | null>(null);
  const toast = useToast();

  useEffect(() => {
    const h = habit.data;
    if (!h) return;
    setName(h.name);
    setKind(h.kind);
    setTarget(String(h.target).replace('.', ','));
    setUnit(h.unit ?? '');
    setEveryDay(!h.weekdays || h.weekdays.length === 7);
    if (h.weekdays) setDays(h.weekdays);
    setReminderOn(Boolean(h.reminder_time));
    if (h.reminder_time) setReminderTime(h.reminder_time.slice(0, 5));
    setIcon(h.icon ?? 'target');
    setColor(h.color ?? 'teal');
  }, [habit.data]);

  const input = {
    name,
    kind,
    target: kind === 'boolean' ? 1 : Number(target.replace(',', '.')),
    unit: kind === 'quantity' ? unit : null,
    weekdays: everyDay ? null : days,
    reminder_time: reminderOn ? reminderTime : null,
    icon,
    color,
  };
  const validation = habitInputSchema.safeParse(input);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/habitos'));

  if (!isNew && habit.isPending) {
    return (
      <Screen title="Hábito">
        <SkeletonCard />
      </Screen>
    );
  }

  function onSave() {
    if (!validation.success) return;
    save.mutate(
      { id: isNew ? null : id, input: validation.data },
      {
        onSuccess: async (saved) => {
          let warning: string | null = null;
          try {
            const ok = await syncReminder(
              { kind: 'habit', id: saved.id },
              validation.data.reminder_time ? 0 : null,
              { time: validation.data.reminder_time ?? '00:00', weekdays: validation.data.weekdays ?? null, timezone: tz },
            );
            if (!ok) (warning = 'Hábito salvo, mas não há próximo horário para lembrar.');
          } catch {
            (warning = 'Hábito salvo, mas não foi possível agendar o lembrete.');
          }
          if (isNew) router.replace(`/habito/${saved.id}`);
          if (warning) toast.show(warning);
          else toast.success(isNew ? 'Criado' : 'Salvo');
        },
      },
    );
  }

  function onArchive() {
    const go = () => archive.mutate(id, { onSuccess: back });
    const msg = 'Arquivar este hábito? O histórico é mantido, mas ele some das listas.';
    if (Platform.OS === 'web') {
      if (window.confirm(msg)) go();
    } else {
      Alert.alert('Arquivar hábito', msg, [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Arquivar', style: 'destructive', onPress: go },
      ]);
    }
  }

  const h = habit.data;
  const stats =
    h && logs.data
      ? {
          streak: currentStreak(h, logs.data, today),
          best: bestStreak(h, logs.data, today),
          score: habitScore(h, logs.data, today),
          month: consistency(h, logs.data, addDays(today, -29), today, today),
          total: logs.data.filter((l) => l.value >= h.target).length,
        }
      : null;
  const look = habitStyle({ icon, color });
  const minDate = addDays(today, -365);
  const notes = (logs.data ?? []).filter((l) => l.note).sort((a, b) => b.local_date.localeCompare(a.local_date)).slice(0, 5);

  return (
    <Screen title={isNew ? 'Novo hábito' : (h?.name ?? 'Hábito')}>
      {stats && h ? (
        <>
          <Card>
            <View style={styles.hero}>
              <ScoreRing score={stats.score} color={look.color} />
              <View style={styles.heroStats}>
                <Text variant="label">Pontuação do hábito</Text>
                <Text variant="caption" tone="muted">
                  Sobe com constância e cai aos poucos quando você falha; um dia perdido não zera.
                </Text>
                <View style={styles.stats}>
                  <View style={styles.stat}>
                    <BigNumber main={String(stats.streak)} size="title" />
                    <Text variant="caption" tone="muted">sequência</Text>
                  </View>
                  <View style={styles.stat}>
                    <BigNumber main={String(stats.best)} size="title" />
                    <Text variant="caption" tone="muted">melhor</Text>
                  </View>
                  <View style={styles.stat}>
                    <BigNumber main={stats.month.scheduled ? String(Math.round(stats.month.rate * 100)) : '—'} unit={stats.month.scheduled ? '%' : undefined} size="title" />
                    <Text variant="caption" tone="muted">30 dias</Text>
                  </View>
                </View>
              </View>
            </View>
          </Card>

          <Card title="Calendário" right={<Text variant="caption" tone="faint">{stats.total} dias feitos</Text>}>
            <MonthCalendar
              habit={h}
              logs={logs.data ?? []}
              month={month}
              today={today}
              minMonth={{ year: minDate.year, month: minDate.month }}
              color={look.color}
              onMonth={setMonth}
              onDay={setOpenDay}
            />
            <Text variant="caption" tone="faint">Toque num dia para marcar, desmarcar ou anotar.</Text>
          </Card>

          <Card title="Por semana">
            <WeeklyBars habit={h} logs={logs.data ?? []} today={today} color={look.color} />
          </Card>

          {notes.length > 0 ? (
            <Card title="Notas recentes">
              {notes.map((n) => (
                <Pressable key={n.local_date} accessibilityRole="button" onPress={() => setOpenDay(n.local_date)} style={styles.note}>
                  <Text variant="caption" tone="muted">{dayTitle(n.local_date)}</Text>
                  <Text numberOfLines={3}>{n.note}</Text>
                </Pressable>
              ))}
            </Card>
          ) : null}

          <DaySheet habit={h} date={openDay} log={logs.data?.find((l) => l.local_date === openDay)} today={today} onClose={() => setOpenDay(null)} />
        </>
      ) : null}

      <Card title={isNew ? undefined : 'Editar'}>
        <TextField label="Nome" value={name} onChangeText={setName} maxLength={80} placeholder="Ex.: Ler, Beber água" />
        <Text variant="label" tone="muted">Ícone</Text>
        <View style={styles.grid}>
          {Object.entries(HABIT_ICONS).map(([key, Icon]) => (
            <Pressable
              key={key}
              accessibilityRole="radio"
              accessibilityLabel={`Ícone ${key}`}
              accessibilityState={{ selected: icon === key }}
              onPress={() => setIcon(key)}
              style={[styles.pick, icon === key && { borderColor: look.color, backgroundColor: alpha(look.color, 0.16) }]}
            >
              <Icon color={icon === key ? look.color : colors.textMuted} size={20} />
            </Pressable>
          ))}
        </View>
        <Text variant="label" tone="muted">Cor</Text>
        <View style={styles.grid}>
          {Object.entries(HABIT_COLORS).map(([key, hex]) => (
            <Pressable
              key={key}
              accessibilityRole="radio"
              accessibilityLabel={`Cor ${key}`}
              accessibilityState={{ selected: color === key }}
              onPress={() => setColor(key)}
              style={[styles.swatch, { backgroundColor: hex }, color === key && styles.swatchOn]}
            />
          ))}
        </View>
        <Text variant="label" tone="muted">Tipo</Text>
        <View style={styles.chips}>
          <Chip label="Sim / não" selected={kind === 'boolean'} onPress={() => setKind('boolean')} />
          <Chip label="Quantidade com meta" selected={kind === 'quantity'} onPress={() => setKind('quantity')} />
        </View>
        {kind === 'quantity' ? (
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <TextField label="Meta por dia" value={target} onChangeText={setTarget} keyboardType="decimal-pad" />
            </View>
            <View style={{ flex: 1 }}>
              <TextField label="Unidade" value={unit} onChangeText={setUnit} maxLength={20} placeholder="copos, páginas" />
            </View>
          </View>
        ) : null}
        <Text variant="label" tone="muted">Quando</Text>
        <View style={styles.chips}>
          <Chip label="Todos os dias" selected={everyDay} onPress={() => setEveryDay(true)} />
          <Chip label="Dias específicos" selected={!everyDay} onPress={() => setEveryDay(false)} />
        </View>
        {!everyDay ? <WeekdayPicker value={days} onChange={setDays} /> : null}
        <View style={styles.switchRow}>
          <Text style={{ flex: 1 }}>Lembrete</Text>
          <Switch
            value={reminderOn}
            onValueChange={setReminderOn}
            trackColor={{ true: colors.petrol, false: colors.surface3 }}
            thumbColor={reminderOn ? colors.accent : colors.textMuted}
            accessibilityLabel="Lembrete"
          />
        </View>
        {reminderOn ? <TimeField label="Horário do lembrete" value={reminderTime} onChange={setReminderTime} /> : null}
        {!validation.success && name ? <Text tone="danger">{validation.error.issues[0]?.message}</Text> : null}
        {save.isError ? <Text tone="danger">Não foi possível salvar.</Text> : null}
        <Button label={isNew ? 'Criar hábito' : 'Salvar'} disabled={!validation.success} loading={save.isPending} onPress={onSave} />
      </Card>

      {!isNew ? <Button label="Arquivar hábito" variant="danger" icon={Archive} loading={archive.isPending} onPress={onArchive} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  heroStats: { flex: 1, gap: space.xs },
  stats: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space.xs },
  note: { gap: 2, paddingVertical: space.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  pick: { width: 44, height: 44, borderRadius: radius.sm, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  swatch: { width: 30, height: 30, borderRadius: 15, borderWidth: 3, borderColor: 'transparent' },
  swatchOn: { borderColor: colors.text },
  stat: { alignItems: 'center', gap: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  row: { flexDirection: 'row', gap: space.md },
  switchRow: { flexDirection: 'row', alignItems: 'center' },
});
