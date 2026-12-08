import { describeWeekdays } from '@vyron/core';
import { router } from 'expo-router';
import { Bell, Plus } from 'lucide-react-native';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { useRoutines } from '@/features/habits/api';
import { Button, Card, Screen, Text, IconButton } from '@/ui/components';
import { colors, radius, space } from '@/ui/tokens';

export default function RotinasScreen() {
  const routines = useRoutines();
  return (
    <Screen
      title="Rotinas"
      right={
        <IconButton icon={Plus} label="Nova rotina" onPress={() => router.push('/rotina/novo')} variant="primary" />
      }
    >
      {routines.isPending ? <ActivityIndicator color={colors.accent} /> : null}
      {routines.isError ? <Text tone="danger">Não foi possível carregar as rotinas.</Text> : null}
      {routines.data?.length === 0 ? (
        <Card>
          <Text tone="muted">Crie rotinas como "Manhã" ou "Noite", com os passos em ordem, os dias da semana e um lembrete para começar.</Text>
          <Button label="Criar rotina" icon={Plus} onPress={() => router.push('/rotina/novo')} />
        </Card>
      ) : null}
      {routines.data?.map((r) => (
        <Pressable key={r.id} accessibilityRole="button" onPress={() => router.push(`/rotina/${r.id}`)} style={styles.row}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text>{r.name}</Text>
            <Text variant="caption" tone="muted">
              {describeWeekdays(r.weekdays)}
              {r.start_time ? ` · ${r.start_time.slice(0, 5)}` : ''} · {r.routine_items.length} passo{r.routine_items.length === 1 ? '' : 's'}
            </Text>
          </View>
          {r.reminder ? <Bell color={colors.petrolLight} size={18} /> : null}
        </Pressable>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    backgroundColor: colors.surface1,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
});
