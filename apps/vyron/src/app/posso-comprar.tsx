import { useLocalSearchParams } from 'expo-router';

import { CanIBuyPanel } from '@/features/finance/CanIBuy';
import { Card, Screen, Text } from '@/ui/components';

export default function PossoComprarScreen() {
  const p = useLocalSearchParams<{ item?: string; price?: string }>();
  return (
    <Screen title="Posso comprar?" fallback="/financas">
      <Text variant="caption" tone="muted">
        Diga o preço: o Vyron olha o que sobra no mês e, se quiser, o limite da categoria. Na dúvida, decida amanhã.
      </Text>
      <Card>
        <CanIBuyPanel initialItem={p.item ?? ''} initialPriceCents={p.price ? Number(p.price) : null} />
      </Card>
    </Screen>
  );
}
