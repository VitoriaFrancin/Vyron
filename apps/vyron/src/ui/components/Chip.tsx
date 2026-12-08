import { Pressable, StyleSheet } from 'react-native';

import { haptic } from '@/ui/haptics';
import { colors, radius, space } from '@/ui/tokens';

import { Text } from './Text';

export function Chip({ label, selected = false, tone = 'default', onPress }: {
  label: string;
  selected?: boolean;
  tone?: 'default' | 'success' | 'accent';
  onPress?: () => void;
}) {
  const color = tone === 'success' ? colors.success : tone === 'accent' ? colors.accent : colors.text;
  return (
    <Pressable
      disabled={!onPress}
      onPress={
        onPress
          ? () => {
              haptic.tap();
              onPress();
            }
          : undefined
      }
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityState={onPress ? { selected } : undefined}
      hitSlop={4}
      style={({ pressed }) => [styles.chip, selected && styles.selected, pressed && { opacity: 0.7 }]}
    >
      <Text variant="caption" style={{ color }}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    paddingVertical: 8,
    minHeight: 36,
    justifyContent: 'center',
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
    alignSelf: 'flex-start',
  },
  selected: { borderColor: colors.borderStrong, backgroundColor: colors.petrolDeep },
});
