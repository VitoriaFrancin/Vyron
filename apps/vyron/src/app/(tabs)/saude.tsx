import { HeartPulse } from 'lucide-react-native';

import { EmptyState, Screen } from '@/ui/components';

export default function SaudeScreen() {
  return (
    <Screen title="Saúde">
      <EmptyState
        icon={HeartPulse}
        title="Treinos, alimentação e medicamentos"
        description="Medicamentos chegam na Fase 6, treinos na Fase 7 e alimentação na Fase 8. Dados de saúde só serão acessíveis pela IA se você autorizar."
      />
    </Screen>
  );
}
