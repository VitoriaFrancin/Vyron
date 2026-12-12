import { addDays, civilToIso, describeWeekdays, today as todayIn, weeklyFrequency } from '@vyron/core';
import { router } from 'expo-router';
import { ChevronRight, Dumbbell, Flame, Minus, Play, Plus, TrendingUp } from 'lucide-react-native';
import { Pressable, StyleSheet, Switch, View } from 'react-native';

import { useSessions, useSetRotation, useSetWeeklyGoal, useTemplates, useWorkoutSettings } from '@/features/fitness/api';
import { TodayWorkoutCard } from '@/features/fitness/TodayWorkoutCard';
import { useStartFromTemplate } from '@/features/fitness/useStartFromTemplate';
import { useProfile } from '@/features/profile/useProfile';
import { Button, Card, Screen, Text, IconButton, SkeletonCard } from '@/ui/components';
import { colors, radius, space } from '@/ui/tokens';

const WEEKS = 8;

export default function TreinosScreen() {
  const tz = useProfile().data?.timezone ?? 'America/Sao_Paulo';
  const today = todayIn(tz);
  const templates = useTemplates();
  const sessions = useSessions(civilToIso(addDays(today, -7 * WEEKS)));
  const settings = useWorkoutSettings();
  const setGoal = useSetWeeklyGoal();
  const setRotation = useSetRotation();
  const rotation = settings.data?.rotation ?? false;
  const queue = (templates.data ?? []).filter((t) => t.weekdays?.length);
  const start = useStartFromTemplate();

  const goal = settings.data?.weekly_goal ?? 3;
  const finished = (sessions.data ?? []).filter((s) => s.finished_at);
  const freq = weeklyFrequency(finished.map((s) => s.local_date), today, WEEKS, goal);
  const maxCount = Math.max(goal, ...freq.counts.map((c) => c.count));

  return (
    <Screen
      title="Treinos"
      right={
        <IconButton icon={Plus} label="Nova ficha" onPress={() => router.push('/ficha/nova')} variant="primary" />
      }
    >
      <TodayWorkoutCard />

      <Card title="Frequência">
        <View style={styles.between}>
          <View>
            <Text variant="title">
              {freq.thisWeek} de {goal}
            </Text>
            <Text variant="caption" tone="muted">
              treinos nesta semana
            </Text>
          </View>
          <View style={styles.rowIcon}>
            <Flame color={freq.streak ? colors.warning : colors.textFaint} size={18} />
            <Text variant="label">
              {freq.streak} semana{freq.streak === 1 ? '' : 's'} na meta
            </Text>
          </View>
        </View>
        <View style={styles.chart}>
          {freq.counts.map((c, i) => (
            <View key={c.week} style={styles.col} accessible accessibilityLabel={`Semana de ${c.week.slice(8, 10)}/${c.week.slice(5, 7)}: ${c.count} treinos`}>
              <View style={styles.barArea}>
                <View
                  style={[
                    styles.bar,
                    { height: `${Math.max(4, (c.count / maxCount) * 100)}%`, backgroundColor: c.count >= goal ? colors.accent : i === freq.counts.length - 1 ? colors.petrol : colors.surface3 },
                  ]}
                />
              </View>
              <Text variant="caption" tone="faint" style={{ fontSize: 10 }}>
                {c.week.slice(8, 10)}/{c.week.slice(5, 7)}
              </Text>
            </View>
          ))}
        </View>
        <View style={styles.between}>
          <Text tone="muted">Meta semanal</Text>
          <View style={styles.rowIcon}>
            <Pressable accessibilityRole="button" accessibilityLabel="Diminuir meta" disabled={goal <= 1} onPress={() => setGoal.mutate(goal - 1)} style={styles.step} hitSlop={6}>
              <Minus color={colors.text} size={16} />
            </Pressable>
            <Text variant="label">{goal}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Aumentar meta" disabled={goal >= 14} onPress={() => setGoal.mutate(goal + 1)} style={styles.step} hitSlop={6}>
              <Plus color={colors.text} size={16} />
            </Pressable>
          </View>
        </View>
      </Card>

      <Card title="Sequência">
        <View style={styles.between}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text>Treinar em sequência</Text>
            <Text variant="caption" tone="muted">
              {queue.length > 1 ? queue.map((t) => t.name).join(' → ') : 'Marque dias nas fichas para formar a sequência.'}
            </Text>
          </View>
          <Switch
            value={rotation}
            disabled={setRotation.isPending}
            onValueChange={(v) => setRotation.mutate(v)}
            trackColor={{ true: colors.petrol, false: colors.surface3 }}
            thumbColor={rotation ? colors.accent : colors.textMuted}
            accessibilityLabel="Treinar em sequência"
          />
        </View>
        <Text variant="caption" tone="faint">
          {rotation
            ? 'Os dias marcados nas fichas viram dias de treino. Se faltar, o treino não é pulado: ele aparece no próximo dia.'
            : 'Desligado: cada ficha vale só no dia da semana dela.'}
        </Text>
      </Card>

      <Card title="Fichas">
        {templates.isPending ? <SkeletonCard /> : null}
        {templates.isError ? <Text tone="danger">Não foi possível carregar.</Text> : null}
        {templates.data?.length === 0 ? (
          <>
            <Text tone="muted">Monte suas fichas (ex.: A — peito e tríceps, B — costas e bíceps, C — pernas) e escolha os dias.</Text>
            <Button label="Criar ficha" icon={Plus} onPress={() => router.push('/ficha/nova')} />
          </>
        ) : null}
        {templates.data?.map((t) => (
          <View key={t.id} style={styles.tpl}>
            <Pressable accessibilityRole="button" onPress={() => router.push(`/ficha/${t.id}`)} style={{ flex: 1, gap: 2 }}>
              <Text>{t.name}</Text>
              <Text variant="caption" tone="faint">
                {t.workout_template_exercises.length} exercício{t.workout_template_exercises.length === 1 ? '' : 's'} ·{' '}
                {t.weekdays?.length ? describeWeekdays(t.weekdays) : 'sem dia fixo'}
                {t.reminder_time ? ` · ${t.reminder_time}` : ''}
              </Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={`Começar ${t.name}`} onPress={() => start.start(t)} style={styles.play} hitSlop={6}>
              <Play color={colors.onPrimary} size={16} />
            </Pressable>
          </View>
        ))}
        {start.error ? <Text tone="danger">Não foi possível começar o treino.</Text> : null}
      </Card>

      <Card title="Últimos treinos">
        {sessions.data && finished.length === 0 ? <Text tone="muted">Nenhum treino concluído ainda.</Text> : null}
        {finished.slice(0, 8).map((s) => (
          <Pressable key={s.id} accessibilityRole="button" onPress={() => router.push(`/treino/${s.id}`)} style={styles.tpl}>
            <Dumbbell color={colors.petrolLight} size={16} />
            <Text style={{ flex: 1 }}>{s.name}</Text>
            <Text variant="caption" tone="faint">
              {s.local_date.slice(8, 10)}/{s.local_date.slice(5, 7)}
            </Text>
            <ChevronRight color={colors.textFaint} size={16} />
          </Pressable>
        ))}
      </Card>

      <Button label="Evolução por exercício" variant="secondary" icon={TrendingUp} onPress={() => router.push('/exercicio/lista')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  rowIcon: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexShrink: 1 },
  chart: { flexDirection: 'row', height: 90, gap: space.sm },
  col: { flex: 1, alignItems: 'center', gap: 4 },
  barArea: { flex: 1, width: '100%', alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: 16, borderRadius: 4 },
  step: { width: 30, height: 30, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  tpl: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 6 },
  play: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
});
