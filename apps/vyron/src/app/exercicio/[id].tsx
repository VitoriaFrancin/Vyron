import { bestOf, formatKg, formatPace, progressByDay } from '@vyron/core';
import { router, useLocalSearchParams } from 'expo-router';
import { ChevronRight, Trophy } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useExercises, useSetHistory } from '@/features/fitness/api';
import { DemoAnimation } from '@/features/fitness/ExerciseDemo';
import { Card, Chip, Screen, Text, SkeletonCard } from '@/ui/components';
import { colors, space } from '@/ui/tokens';

type Metric = 'maxWeight' | 'e1rm' | 'volume' | 'distanceM' | 'pace';
const LABEL: Record<Metric, string> = { maxWeight: 'Maior carga', e1rm: '1RM estimado', volume: 'Volume', distanceM: 'Distância', pace: 'Ritmo' };

export default function ExercicioScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const exercises = useExercises();
  const history = useSetHistory();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/treinos'));

  if (exercises.isPending || history.isPending) {
    return (
      <Screen title="Evolução">
        <SkeletonCard />
      </Screen>
    );
  }
  if (exercises.isError || history.isError) {
    return (
      <Screen title="Evolução">
        <Text tone="danger">Não foi possível carregar.</Text>
      </Screen>
    );
  }

  if (id === 'lista') {
    const used = [...new Set(history.data.map((h) => h.exercise_id))]
      .map((eid) => ({ ex: exercises.data.find((e) => e.id === eid), sessions: new Set(history.data.filter((h) => h.exercise_id === eid).map((h) => h.session_id)).size }))
      .filter((x) => x.ex)
      .sort((a, b) => b.sessions - a.sessions);
    return (
      <Screen title="Evolução">
        <Card>
          {used.length === 0 ? <Text tone="muted">Conclua alguns treinos para ver a evolução.</Text> : null}
          {used.map(({ ex, sessions }) => (
            <Pressable key={ex!.id} accessibilityRole="button" onPress={() => router.push(`/exercicio/${ex!.id}`)} style={styles.row}>
              <Text style={{ flex: 1 }}>{ex!.name}</Text>
              <Text variant="caption" tone="faint">
                {sessions} treino{sessions === 1 ? '' : 's'}
              </Text>
              <ChevronRight color={colors.textFaint} size={16} />
            </Pressable>
          ))}
        </Card>
      </Screen>
    );
  }

  return <Progress id={id} name={exercises.data.find((e) => e.id === id)?.name ?? 'Exercício'} cardio={exercises.data.find((e) => e.id === id)?.kind === 'cardio'} demo={exercises.data.find((e) => e.id === id)?.demo ?? null} history={history.data} onBack={back} />;
}

function Progress({ id, name, cardio, demo, history, onBack }: { id: string; name: string; cardio: boolean; demo: string | null; history: Parameters<typeof progressByDay>[0]; onBack: () => void }) {
  const [metric, setMetric] = useState<Metric>(cardio ? 'distanceM' : 'maxWeight');
  const points = progressByDay(history, id).slice(-20);
  const best = bestOf(history.filter((h) => h.exercise_id === id));
  const val = (p: (typeof points)[number]) => (metric === 'pace' ? (p.pace ?? 0) : p[metric]);
  const values = points.map(val).filter((v) => v > 0);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const fmt = (v: number) =>
    metric === 'pace' ? formatPace(v) : metric === 'distanceM' ? `${(v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} km` : metric === 'volume' ? `${Math.round(v).toLocaleString('pt-BR')} kg` : formatKg(v);
  const metrics: Metric[] = cardio ? ['distanceM', 'pace'] : ['maxWeight', 'e1rm', 'volume'];

  return (
    <Screen title={name}>
      {demo ? (
        <Card title="Como fazer">
          <DemoAnimation demo={demo} label={name} />
        </Card>
      ) : null}
      <Card title="Recordes">
        <View style={styles.row}>
          <Trophy color={colors.warning} size={18} />
          <Text>
            {cardio
              ? `${best.maxDistanceM ? `${(best.maxDistanceM / 1000).toLocaleString('pt-BR')} km` : '—'}${best.bestPaceSPerKm ? ` · ${formatPace(best.bestPaceSPerKm)}` : ''}`
              : `${best.maxWeight ? formatKg(best.maxWeight) : '—'} · 1RM est. ${best.maxE1rm ? formatKg(best.maxE1rm) : '—'}`}
          </Text>
        </View>
      </Card>
      <Card title="Evolução">
        <View style={styles.chips}>
          {metrics.map((m) => (
            <Chip key={m} label={LABEL[m]} selected={metric === m} onPress={() => setMetric(m)} />
          ))}
        </View>
        {points.length < 2 ? <Text tone="muted">Faça este exercício em pelo menos 2 treinos para ver o gráfico.</Text> : null}
        {points.length >= 2 ? (
          <>
            <View style={styles.chart}>
              {points.map((p) => {
                const v = val(p);
                // ritmo: menor é melhor, então a barra cresce ao contrário
                const ratio = !v ? 0 : max === min ? 0.6 : metric === 'pace' ? 0.15 + ((max - v) / (max - min)) * 0.85 : 0.15 + ((v - min) / (max - min)) * 0.85;
                return (
                  <View key={p.date} style={styles.col} accessible accessibilityLabel={`${p.date.slice(8, 10)}/${p.date.slice(5, 7)}: ${v ? fmt(v) : 'sem dado'}`}>
                    <View style={styles.barArea}>
                      <View style={[styles.bar, { height: `${ratio * 100}%`, backgroundColor: v === (metric === 'pace' ? min : max) ? colors.accent : colors.petrol }]} />
                    </View>
                  </View>
                );
              })}
            </View>
            <View style={styles.between}>
              <Text variant="caption" tone="faint">
                {points[0]!.date.slice(8, 10)}/{points[0]!.date.slice(5, 7)}
              </Text>
              <Text variant="caption" tone="faint">
                {points.at(-1)!.date.slice(8, 10)}/{points.at(-1)!.date.slice(5, 7)}
              </Text>
            </View>
          </>
        ) : null}
        {points
          .slice()
          .reverse()
          .slice(0, 6)
          .map((p) => (
            <View key={p.date} style={styles.between}>
              <Text variant="caption" tone="muted">
                {p.date.slice(8, 10)}/{p.date.slice(5, 7)}
              </Text>
              <Text variant="caption">{val(p) ? fmt(val(p)) : '—'}</Text>
            </View>
          ))}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 6 },
  between: { flexDirection: 'row', justifyContent: 'space-between' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chart: { flexDirection: 'row', height: 130, gap: 4 },
  col: { flex: 1 },
  barArea: { flex: 1, justifyContent: 'flex-end' },
  bar: { borderRadius: 3, minHeight: 2 },
});
