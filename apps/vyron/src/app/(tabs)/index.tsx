import { formatLongDate, greetingFor } from '@vyron/core';
import { Link } from 'expo-router';
import { CircleUserRound } from 'lucide-react-native';
import { Pressable, StyleSheet } from 'react-native';

import { useProfile } from '@/features/profile/useProfile';
import { Card, Screen, Text } from '@/ui/components';
import { colors, radius } from '@/ui/tokens';

export default function HomeScreen() {
  const profile = useProfile();
  const now = new Date();
  const tz = profile.data?.timezone ?? 'America/Sao_Paulo';
  const name = profile.data?.display_name;

  return (
    <Screen
      subtitle={formatLongDate(now, tz)}
      title={`${greetingFor(now, tz)}${name ? `, ${name}` : ''}`}
      right={
        <Link href="/perfil" asChild>
          <Pressable accessibilityRole="button" accessibilityLabel="Abrir perfil" hitSlop={12} style={styles.avatar}>
            <CircleUserRound color={colors.textMuted} size={22} />
          </Pressable>
        </Link>
      }
    >
      {profile.isError ? (
        <Card title="Erro">
          <Text tone="danger">Não foi possível carregar seu perfil. Verifique a conexão.</Text>
        </Card>
      ) : null}

      {profile.data && !name ? (
        <Card highlight title="Primeiro passo">
          <Text>Como o Vyron deve te chamar?</Text>
          <Link href="/perfil" style={styles.link}>
            <Text variant="label" tone="accent">
              Definir nome no perfil →
            </Text>
          </Link>
        </Card>
      ) : null}

      <Card title="Em construção">
        <Text tone="muted">
          Aqui vão aparecer agenda, tarefas, treino, refeições, medicamentos, finanças, hábitos e metas do dia — cada
          bloco quando o módulo ficar pronto, começando pelo Planner, na Fase 2.
        </Text>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  avatar: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  link: { paddingVertical: 4 },
});
