import { civilToIso, templatesFor, today as todayIn } from '@vyron/core';
import { router } from 'expo-router';
import { Check, Dumbbell, Play } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { useProfile } from '@/features/profile/useProfile';
import { Button, Card, Text } from '@/ui/components';
import { colors, space } from '@/ui/tokens';

import { useSessions, useTemplates } from './api';
import { useStartFromTemplate } from './useStartFromTemplate';

/** Treino programado para hoje (ou em andamento). Some quando não há nada programado. */
export function TodayWorkoutCard({ compact = false }: { compact?: boolean }) {
  const tz = useProfile().data?.timezone ?? 'America/Sao_Paulo';
  const todayIso = civilToIso(todayIn(tz));
  const templates = useTemplates();
  const sessions = useSessions(todayIso);
  const start = useStartFromTemplate();
  if (!templates.data || !sessions.data) return null;

  const open = sessions.data.find((s) => !s.finished_at);
  const scheduled = templatesFor(templates.data, todayIso).filter((t) => t.id !== open?.template_id);
  if (!open && !scheduled.length) return null;

  return (
    <Card title="Treino de hoje">
      {open ? (
        <View style={styles.row}>
          <Dumbbell color={colors.accent} size={20} />
          <Text style={{ flex: 1 }}>{open.name} · em andamento</Text>
          <Button label="Continuar" compact icon={Play} onPress={() => router.push(`/treino/${open.id}`)} />
        </View>
      ) : null}
      {scheduled.map((t) => {
        const done = sessions.data.some((s) => s.template_id === t.id && s.finished_at);
        return (
          <View key={t.id} style={styles.row}>
            {done ? <Check color={colors.success} size={20} /> : <Dumbbell color={colors.petrolLight} size={20} />}
            <View style={{ flex: 1 }}>
              <Text tone={done ? 'muted' : 'default'}>{t.name}</Text>
              {!compact ? (
                <Text variant="caption" tone="faint">
                  {done ? 'feito hoje' : `${t.workout_template_exercises.length} exercício${t.workout_template_exercises.length === 1 ? '' : 's'}`}
                </Text>
              ) : null}
            </View>
            {!done && !open ? <Button label="Começar" compact icon={Play} loading={start.isPending} onPress={() => start.start(t)} /> : null}
          </View>
        );
      })}
      {start.error ? <Text tone="danger">Não foi possível começar o treino.</Text> : null}
    </Card>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: space.md } });
