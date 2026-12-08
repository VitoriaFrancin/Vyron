import { ArrowUpRight, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { haptic } from '@/ui/haptics';
import { colors, glow, radius, space } from '@/ui/tokens';

import { Text } from './Text';

/** Atalho grande (grade 2×2 do assistente): ícone, nome e seta. */
export function ActionTile({ icon: Icon, title, hint, onPress }: { icon: LucideIcon; title: string; hint?: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hint ? `${title}. ${hint}` : title}
      onPress={() => {
        haptic.press();
        onPress();
      }}
      style={({ pressed, focused, hovered }: { pressed: boolean; focused?: boolean; hovered?: boolean }) => [
        styles.tile,
        hovered && { backgroundColor: colors.surface2 },
        focused && { boxShadow: glow.focus },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.top}>
        <View style={styles.icon}>
          <Icon color={colors.petrolLight} size={18} />
        </View>
        <ArrowUpRight color={colors.textFaint} size={18} />
      </View>
      <View style={{ gap: 2 }}>
        <Text variant="label">{title}</Text>
        {hint ? (
          <Text variant="caption" tone="faint" numberOfLines={1}>
            {hint}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: 108,
    justifyContent: 'space-between',
    padding: space.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surface1,
    borderWidth: 1,
    borderColor: colors.border,
  },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  icon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
});
