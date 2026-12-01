import { LinearGradient } from 'expo-linear-gradient';
import type { LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { colors, fonts, fontSize, glow, gradients, radius, space } from '@/ui/tokens';

import { Text } from './Text';

type Props = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  icon?: LucideIcon;
  disabled?: boolean;
  loading?: boolean;
  compact?: boolean;
};

/** Botão em pílula. Primário: gradiente petróleo com brilho. */
export function Button({ label, onPress, variant = 'primary', icon: Icon, disabled = false, loading = false, compact = false }: Props) {
  const inactive = disabled || loading;
  const content = loading ? (
    <ActivityIndicator color={colors.text} />
  ) : (
    <View style={styles.row}>
      {Icon ? <Icon color={variant === 'danger' ? colors.danger : colors.text} size={18} /> : null}
      <Text style={[styles.label, variant === 'danger' && { color: colors.danger }]}>{label}</Text>
    </View>
  );
  const pad = compact ? styles.padCompact : styles.pad;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        variant === 'primary' && !inactive && { boxShadow: glow.primary },
        inactive && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      {variant === 'primary' ? (
        <LinearGradient colors={gradients.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.fill, pad]}>
          {content}
        </LinearGradient>
      ) : (
        <View style={[styles.fill, pad, styles[variant]]}>{content}</View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: radius.pill },
  fill: { borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  pad: { minHeight: 52, paddingHorizontal: space.xl },
  padCompact: { minHeight: 40, paddingHorizontal: space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  secondary: { backgroundColor: colors.surface2, borderColor: colors.border, borderWidth: 1 },
  ghost: { backgroundColor: 'transparent', borderColor: colors.border, borderWidth: 1 },
  danger: { backgroundColor: 'transparent', borderColor: 'rgba(242,107,107,0.5)', borderWidth: 1 },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  label: { fontFamily: fonts.medium, fontSize: fontSize.md, color: colors.text },
});
