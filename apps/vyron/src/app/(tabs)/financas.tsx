import { Wallet } from 'lucide-react-native';

import { EmptyState, Screen } from '@/ui/components';

export default function FinancasScreen() {
  return (
    <Screen title="Finanças">
      <EmptyState
        icon={Wallet}
        title="Contas, cartões e despesas"
        description="O módulo financeiro chega na Fase 5, com cadastro manual e importação de extrato OFX/CSV."
      />
    </Screen>
  );
}
