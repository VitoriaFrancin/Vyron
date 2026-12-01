import { Sparkles } from 'lucide-react-native';
import { Linking, StyleSheet, Text } from 'react-native';

import { Button, Card, EmptyState, Screen } from '@/ui/components';
import { colors, fontSize } from '@/ui/tokens';

export default function VyronScreen() {
  return (
    <Screen title="Vyron">
      <EmptyState
        icon={Sparkles}
        title="Converse pelo Claude"
        description="O Vyron usa a sua assinatura do Claude. Abra o Claude e peça, por exemplo: “quem sou eu no Vyron?”."
      />
      <Button label="Abrir o Claude" onPress={() => void Linking.openURL('https://claude.ai/new')} />
      <Card title="Ações que precisam da sua confirmação">
        <Text style={styles.body}>
          Quando o Claude propuser algo sensível, como registrar uma despesa, a confirmação aparecerá aqui. Ainda não há
          ferramentas que gravem dados.
        </Text>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { color: colors.text, fontSize: fontSize.md, lineHeight: 22 },
});
