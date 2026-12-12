import { View } from 'react-native';

import { Card, Chip, Text } from '@/ui/components';
import { setThemeMode, type ThemeMode, themeMode } from '@/ui/theme';
import { space } from '@/ui/tokens';

const OPTIONS: { mode: ThemeMode; label: string }[] = [
  { mode: 'light', label: 'Claro' },
  { mode: 'dark', label: 'Noturno' },
  { mode: 'system', label: 'Igual ao celular' },
];

/** Escolha do tema. Trocar recarrega o app (as cores são definidas ao abrir). */
export function ThemeCard() {
  return (
    <Card title="Aparência">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {OPTIONS.map((o) => (
          <Chip key={o.mode} label={o.label} selected={themeMode === o.mode} onPress={() => themeMode !== o.mode && void setThemeMode(o.mode)} />
        ))}
      </View>
      <Text variant="caption" tone="faint">
        Ao trocar, o app recarrega para aplicar as cores.
      </Text>
    </Card>
  );
}
