import { Pressable, StyleSheet } from 'react-native';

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
      onPress={onPress}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityState={onPress ? { selected } : undefined}
      style={[styles.chip, selected && styles.selected]}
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
    paddingVertical: 6,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
    alignSelf: 'flex-start',
  },
  selected: { borderColor: colors.borderStrong, backgroundColor: colors.petrolDeep },
});
