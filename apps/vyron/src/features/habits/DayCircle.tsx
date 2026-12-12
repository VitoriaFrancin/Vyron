import type { DayStatus } from '@vyron/core';
import { Check, X } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/ui/components';
import { colors } from '@/ui/tokens';

import { alpha } from './style';

export const STATUS_LABEL: Record<DayStatus, string> = {
  done: 'feito',
  partial: 'parcial',
  missed: 'não feito',
  pending: 'pendente',
  off: 'sem programação',
  future: 'futuro',
  before: 'antes do hábito',
};

/** Círculo de um dia: cheio (feito), anel parcial, vermelho (falhou), tracejado (pendente/folga). */
export function DayCircle({
  status,
  label,
  color,
  size = 34,
  hasNote,
  onPress,
  onLongPress,
  a11yDate,
}: {
  status: DayStatus;
  label: string;
  color: string;
  size?: number;
  hasNote?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  a11yDate: string;
}) {
  const disabled = status === 'future' || status === 'before';
  const base = { width: size, height: size, borderRadius: size / 2 };
  const look =
    status === 'done'
      ? { backgroundColor: color, borderColor: color }
      : status === 'partial'
        ? { backgroundColor: alpha(color, 0.18), borderColor: color }
        : status === 'missed'
          ? { backgroundColor: alpha(colors.danger, 0.14), borderColor: alpha(colors.danger, 0.6) }
          : status === 'pending'
            ? { borderColor: color, borderStyle: 'dashed' as const }
            : { borderColor: colors.border, opacity: disabled ? 0.35 : 0.7 };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${a11yDate}: ${STATUS_LABEL[status]}${hasNote ? ', com nota' : ''}`}
      disabled={disabled || !onPress}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      hitSlop={4}
      style={[styles.circle, base, look]}
    >
      {status === 'done' ? (
        <Check color={colors.bg} size={size * 0.45} strokeWidth={3} />
      ) : status === 'missed' ? (
        <X color={colors.danger} size={size * 0.4} strokeWidth={2.5} />
      ) : (
        <Text variant="caption" tone={status === 'off' || disabled ? 'faint' : 'default'} style={{ fontSize: size * 0.36, lineHeight: size * 0.44 }}>
          {label}
        </Text>
      )}
      {hasNote ? <View style={[styles.dot, { backgroundColor: colors.warning }]} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  dot: { position: 'absolute', top: -1, right: -1, width: 7, height: 7, borderRadius: 4, borderWidth: 1, borderColor: colors.bg },
});
