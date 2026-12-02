import { civilToIso, today as todayIn } from '@vyron/core';
import { router } from 'expo-router';
import { Droplet, Utensils } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { useProfile } from '@/features/profile/useProfile';
import { Card, Text } from '@/ui/components';
import { colors, radius, space } from '@/ui/tokens';

import { useEntries, useNutritionSettings, useWater } from './api';

/** Calorias e água de hoje (tela Início). */
export function NutritionCard() {
  const tz = useProfile().data?.timezone ?? 'America/Sao_Paulo';
  const d = civilToIso(todayIn(tz));
  const entries = useEntries(d, d);
  const water = useWater(d, d);
  const settings = useNutritionSettings();
  if (!entries.data || !water.data || !settings.data) return null;
  const kcal = entries.data.reduce((s, e) => s + e.kcal, 0);
  const ml = water.data.reduce((s, w) => s + w.ml, 0);
  const goal = settings.data.kcal_goal;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Abrir alimentação" onPress={() => router.push('/alimentacao')}>
      <Card title="Alimentação">
        <View style={styles.row}>
          <Utensils color={colors.petrolLight} size={18} />
          <Text style={{ flex: 1 }}>
            {kcal.toLocaleString('pt-BR')}
            {goal ? ` / ${goal.toLocaleString('pt-BR')}` : ''} kcal
          </Text>
          <Droplet color={colors.accent} size={18} />
          <Text>
            {(ml / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} / {(settings.data.water_goal_ml / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} L
          </Text>
        </View>
        {goal ? (
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${Math.min(100, (kcal / goal) * 100)}%`, backgroundColor: kcal > goal * 1.1 ? colors.warning : colors.accent }]} />
          </View>
        ) : null}
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  track: { height: 6, borderRadius: radius.pill, backgroundColor: colors.surface3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: radius.pill },
});
