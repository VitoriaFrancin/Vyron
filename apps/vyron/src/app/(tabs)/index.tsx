import { formatLongDate, greetingFor } from '@vyron/core';
import { Link } from 'expo-router';
import { CircleUserRound } from 'lucide-react-native';
import { Pressable, StyleSheet, Text } from 'react-native';

import { useProfile } from '@/features/profile/useProfile';
import { Card, Screen } from '@/ui/components';
import { colors, fontSize, space } from '@/ui/tokens';

export default function HomeScreen() {
  const profile = useProfile();
  const now = new Date();
  const tz = profile.data?.timezone ?? 'America/Sao_Paulo';
  const name = profile.data?.display_name;

  return (
    <Screen
      right={
        <Link href="/perfil" asChild>
          <Pressable accessibilityRole="button" accessibilityLabel="Abrir perfil" hitSlop={12}>
            <CircleUserRound color={colors.textMuted} size={28} />
          </Pressable>
        </Link>
      }
      title={`${greetingFor(now, tz)}${name ? `, ${name}` : ''}`}
    >
      <Text style={styles.date}>{formatLongDate(now, tz)}</Text>

      {profile.isError ? (
        <Card title="Erro">
          <Text style={styles.error}>Não foi possível carregar seu perfil. Verifique a conexão.</Text>
        </Card>
      ) : null}

      {profile.data && !name ? (
        <Card title="Primeiro passo">
          <Text style={styles.body}>Como o Vyron deve te chamar?</Text>
          <Link href="/perfil" style={styles.link}>
            Definir nome no perfil
          </Link>
        </Card>
      ) : null}

      <Card title="Em construção">
        <Text style={styles.body}>
          Esta tela vai reunir agenda, tarefas, treino, refeições, medicamentos, finanças, hábitos e metas do dia. Cada
          bloco aparece aqui quando o módulo correspondente ficar pronto — começando pelo Planner, na Fase 2.
        </Text>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  date: { color: colors.textMuted, fontSize: fontSize.md, marginTop: -space.sm },
  body: { color: colors.text, fontSize: fontSize.md, lineHeight: 22 },
  error: { color: colors.danger, fontSize: fontSize.sm },
  link: { color: colors.primary, fontSize: fontSize.md, fontWeight: '600', paddingVertical: space.xs },
});
