import { formatBRL, splitInstallments } from '@vyron/core';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, fontSize, radius, space } from '@/ui/tokens';

// Tela da Fase 0: prova que o app roda em Android e web e que usa regras de @vyron/core.
// Não é o dashboard; será substituída na Fase 1.
const demoPlan = splitInstallments(10000, 3);

export default function Fase0Screen() {
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.brand}>VYRON</Text>
        <Text style={styles.subtitle}>Fase 0 · verificação técnica</Text>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Regra compartilhada (@vyron/core)</Text>
          <Text style={styles.body}>
            {formatBRL(10000)} em 3 parcelas: {demoPlan.map(formatBRL).join(' + ')}
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: space.lg, gap: space.lg, maxWidth: 720, width: '100%', alignSelf: 'center' },
  brand: { color: colors.accent, fontSize: fontSize.xxl, fontWeight: '700', letterSpacing: 8 },
  subtitle: { color: colors.textMuted, fontSize: fontSize.sm },
  card: {
    backgroundColor: colors.surface1,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: space.lg,
    gap: space.sm,
  },
  cardTitle: { color: colors.text, fontSize: fontSize.md, fontWeight: '600' },
  body: { color: colors.textMuted, fontSize: fontSize.sm },
});
