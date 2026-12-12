import type { LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet } from 'react-native';

import { haptic } from '@/ui/haptics';
import { colors, glow } from '@/ui/tokens';

/** Botão redondo só com ícone (44 px: área mínima de toque). `label` vira o nome lido pelo leitor de tela. */
export function IconButton({ icon: Icon, label, onPress, variant = 'surface', size = 44, disabled = false }: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  variant?: 'surface' | 'primary' | 'ghost';
  size?: number;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={4}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={({ pressed, focused, hovered }: { pressed: boolean; focused?: boolean; hovered?: boolean }) => [
        styles.base,
        { width: size, height: size, borderRadius: size / 2 },
        styles[variant],
        hovered && styles.hover,
        focused && { boxShadow: glow.focus },
        pressed && styles.pressed,
        disabled && { opacity: 0.4 },
      ]}
    >
      <Icon color={variant === 'primary' ? colors.onPrimary : colors.text} size={Math.round(size * 0.45)} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
  surface: { backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.border },
  primary: { backgroundColor: colors.petrol },
  ghost: { backgroundColor: 'transparent' },
  hover: { backgroundColor: colors.surface3 },
  pressed: { opacity: 0.75, transform: [{ scale: 0.94 }] },
});
