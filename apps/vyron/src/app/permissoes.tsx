import { AiPermissionsCard } from '@/features/assistant/AiPermissionsCard';
import { Card, Screen, Text } from '@/ui/components';

export default function PermissoesScreen() {
  return (
    <Screen title="Permissões">
      <AiPermissionsCard />
      <Card title="Como funciona">
        <Text tone="muted">
          Valem para o chat do Vyron e para o conector no app do Claude. O chat usa serviços de IA gratuitos (Mistral, com Groq de reserva), com o
          uso dos dados para treinamento desligado. Saúde e finanças nunca são enviados a esses serviços.
        </Text>
      </Card>
    </Screen>
  );
}
