import { civilToIso, today as todayIn } from '@vyron/core';
import { router } from 'expo-router';
import { Check, Dumbbell, Play } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { useProfile } from '@/features/profile/useProfile';
import { Button, Card, Text } from '@/ui/components';
import { colors, space } from '@/ui/tokens';

import type { Template } from './api';
import { useStartFromTemplate } from './useStartFromTemplate';
import { useWorkoutPlan } from './useWorkoutPlan';

const count = (t: Template) => `${t.workout_template_exercises.length} exercício${t.workout_template_exercises.length === 1 ? '' : 's'}`;

/**
 * Treino de hoje (ou em andamento). No modo fila mostra o próximo da sequência e, se você faltou,
 * oferece o treino atrasado no dia seguinte. Some quando não há nada a fazer.
 */
export function TodayWorkoutCard({ compact = false }: { compact?: boolean }) {
  const tz = useProfile().data?.timezone ?? 'America/Sao_Paulo';
  const todayIso = civilToIso(todayIn(tz));
  const w = useWorkoutPlan();
  const start = useStartFromTemplate();
  if (!w.ready) return null;

  const todays = w.sessions.filter((s) => s.local_date === todayIso);
  const open = todays.find((s) => !s.finished_at);

  let title = 'Treino de hoje';
  let note: string | null = null;
  let rows: { t: Template; done: boolean }[];
  if (w.plan) {
    const { doneToday, suggest, behind, isTrainingDay, next } = w.plan;
    if (doneToday) {
      rows = [{ t: doneToday as Template, done: true }];
      if (next) note = `Próximo: ${next.name}`;
    } else if (suggest) {
      rows = suggest.id === open?.template_id ? [] : [{ t: suggest as Template, done: false }];
      if (behind && !isTrainingDay) title = 'Treino remarcado';
      else if (behind) note = 'Você faltou no último dia de treino; a sequência continua daqui.';
    } else rows = [];
  } else {
    rows = w.forDate(todayIso)
      .filter((t) => t.id !== open?.template_id)
      .map((t) => ({ t, done: todays.some((s) => s.template_id === t.id && s.finished_at) }));
  }
  if (!open && !rows.length) return null;

  return (
    <Card title={title}>
      {open ? (
        <View style={styles.row}>
          <Dumbbell color={colors.accent} size={20} />
          <Text style={{ flex: 1 }}>{open.name} · em andamento</Text>
          <Button label="Continuar" compact icon={Play} onPress={() => router.push(`/treino/${open.id}`)} />
        </View>
      ) : null}
      {rows.map(({ t, done }) => (
        <View key={t.id} style={styles.row}>
          {done ? <Check color={colors.success} size={20} /> : <Dumbbell color={colors.petrolLight} size={20} />}
          <View style={{ flex: 1 }}>
            <Text tone={done ? 'muted' : 'default'}>{t.name}</Text>
            {!compact ? (
              <Text variant="caption" tone="faint">
                {done ? 'feito hoje' : count(t)}
              </Text>
            ) : null}
          </View>
          {!done && !open ? <Button label="Começar" compact icon={Play} loading={start.isPending} onPress={() => start.start(t)} /> : null}
        </View>
      ))}
      {note ? (
        <Text variant="caption" tone="muted">
          {note}
        </Text>
      ) : null}
      {start.error ? <Text tone="danger">Não foi possível começar o treino.</Text> : null}
    </Card>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: space.md } });
