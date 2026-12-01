import { CalendarDays } from 'lucide-react-native';

import { EmptyState, Screen } from '@/ui/components';

export default function DiaScreen() {
  return (
    <Screen title="Dia">
      <EmptyState
        icon={CalendarDays}
        title="Agenda, tarefas e hábitos"
        description="Planner e agenda chegam na Fase 2; rotinas e hábitos na Fase 3. Nada aqui é inventado até lá."
      />
    </Screen>
  );
}
