import { addDays, civilToIso, today as todayIn, weeklySummary } from '@vyron/core';
import { router } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useEntries, useNutritionSettings, usePlan, usePlanChecks, useWater } from '@/features/nutrition/api';
import { useProfile } from '@/features/profile/useProfile';
import { Button, Card, Screen, Text } from '@/ui/components';
import { colors, space } from '@/ui/tokens';

const DOW = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

export default function NutricaoSemanaScreen() {
  const tz = useProfile().data?.timezone ?? 'America/Sao_Paulo';
  const today = todayIn(tz);
  const from = civilToIso(addDays(today, -6));
  const to = civilToIso(today);
  const entries = useEntries(from, to);
  const water = useWater(from, to);
  const checks = usePlanChecks(from, to);
  const plan = usePlan();
  const settings = useNutritionSettings();
  const all = [entries, water, checks, plan, settings];

  if (all.some((q) => q.isPending)) {
    return (
      <Screen title="Semana">
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }
  if (all.some((q) => q.isError)) {
    return (
      <Screen title="Semana">
        <Text tone="danger">Não foi possível carregar.</Text>
      </Screen>
    );
  }

  const goal = settings.data!.kcal_goal;
  const waterGoal = settings.data!.water_goal_ml;
  const planCount = plan.data!.length;
  const dates = Array.from({ length: 7 }, (_, i) => civilToIso(addDays(today, i - 6)));
  const days = dates.map((date) => {
    const e = entries.data!.filter((x) => x.local_date === date);
    const c = checks.data!.filter((x) => x.local_date === date);
    return {
      date,
      kcal: e.reduce((s, x) => s + x.kcal, 0),
      water_ml: water.data!.filter((w) => w.local_date === date).reduce((s, w) => s + w.ml, 0),
      // dias sem nenhuma marcação no plano não contam na adesão (podem ter sido esquecidos)
      plan_total: c.length ? planCount : 0,
      plan_followed: c.filter((x) => x.followed).length,
      has_food: e.length > 0,
    };
  });
  const s = weeklySummary(days, today, goal, waterGoal);
  const maxK = Math.max(goal ?? 0, ...days.map((d) => d.kcal), 1);

  return (
    <Screen title="Resumo da semana" subtitle="Últimos 7 dias">
      <Card highlight>
        <View style={styles.stats}>
          <Stat value={s.avgKcal !== null ? s.avgKcal.toLocaleString('pt-BR') : '—'} label="kcal/dia (média)" />
          <Stat value={s.daysWithinGoal !== null ? `${s.daysWithinGoal}/${s.loggedDays}` : '—'} label="dias na meta" />
          <Stat value={`${s.daysWaterGoal}/7`} label="dias de água ok" />
          <Stat value={s.planAdherence !== null ? `${Math.round(s.planAdherence * 100)}%` : '—'} label="plano seguido" />
        </View>
        <Text variant="caption" tone="faint">
          Média só dos {s.loggedDays} dia{s.loggedDays === 1 ? '' : 's'} com registro. "Na meta" = até 10% acima ou abaixo{goal ? ` de ${goal.toLocaleString('pt-BR')} kcal` : ' (defina uma meta)'}.
        </Text>
      </Card>

      <Card title="Calorias por dia">
        <View style={styles.chart}>
          {s.days.map((d) => {
            const wd = new Date(`${d.date}T12:00:00Z`).getUTCDay();
            const over = goal && d.kcal > goal * 1.1;
            return (
              <View key={d.date} style={styles.col} accessible accessibilityLabel={`${DOW[wd]}: ${d.kcal} kcal`}>
                <Text variant="caption" tone="faint" style={{ fontSize: 9 }}>
                  {d.has_food ? d.kcal : ''}
                </Text>
                <View style={styles.barArea}>
                  {goal ? <View style={[styles.goalLine, { bottom: `${(goal / maxK) * 100}%` }]} /> : null}
                  <View style={[styles.bar, { height: `${(d.kcal / maxK) * 100}%`, backgroundColor: over ? colors.warning : colors.accent }]} />
                </View>
                <Text variant="caption" tone="faint">
                  {DOW[wd]}
                </Text>
              </View>
            );
          })}
        </View>
      </Card>

      <Card title="Água">
        <Text>Média de {(s.avgWaterMl / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} L por dia</Text>
      </Card>

      <Button label="Voltar" variant="secondary" icon={ArrowLeft} onPress={() => (router.canGoBack() ? router.back() : router.replace('/alimentacao'))} />
    </Screen>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ alignItems: 'center', flex: 1, gap: 2 }}>
      <Text variant="title">{value}</Text>
      <Text variant="caption" tone="muted" style={{ textAlign: 'center' }}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', gap: space.sm },
  chart: { flexDirection: 'row', height: 150, gap: space.sm },
  col: { flex: 1, alignItems: 'center', gap: 4 },
  barArea: { flex: 1, width: '100%', alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: 18, borderRadius: 4, minHeight: 2 },
  goalLine: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: colors.textFaint },
});
