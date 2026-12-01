import { ExternalLink } from 'lucide-react-native';
import { Linking, StyleSheet, View } from 'react-native';

import { AiPermissionsCard } from '@/features/assistant/AiPermissionsCard';
import { Button, Card, Orb, Screen, Text } from '@/ui/components';
import { space } from '@/ui/tokens';

export default function VyronScreen() {
  return (
    <Screen>
      <View style={styles.hero}>
        <Orb size={120} />
        <Text variant="overline" tone="accent">
          Vyron
        </Text>
        <Text variant="title" style={styles.center}>
          Converse comigo pelo Claude, usando a{' '}
          <Text variant="serif" tone="accent">
            sua assinatura.
          </Text>
        </Text>
        <Text tone="muted" style={styles.center}>
          Experimente: “como está minha semana?” ou “crie uma tarefa para amanhã: pagar a luz”.
        </Text>
      </View>
      <Button label="Abrir o Claude" icon={ExternalLink} onPress={() => void Linking.openURL('https://claude.ai/new')} />
      <AiPermissionsCard />
      <Card title="Ações aguardando você">
        <Text tone="muted">
          Quando o Claude propuser algo sensível, como registrar uma despesa, a confirmação aparece aqui. Ainda não há
          ferramentas que gravem dados.
        </Text>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: space.md, paddingVertical: space.xl },
  center: { textAlign: 'center', maxWidth: 520 },
});
