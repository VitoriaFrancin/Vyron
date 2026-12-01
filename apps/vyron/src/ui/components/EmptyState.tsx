import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { colors, glow, space } from '@/ui/tokens';

import { Text } from './Text';

/** Estado vazio honesto: diz o que vai existir aqui e quando, sem dados de exemplo. */
export function EmptyState({ icon: Icon, title, description }: { icon: LucideIcon; title: string; description: string }) {
  return (
    <View style={styles.wrap} accessible accessibilityLabel={`${title}. ${description}`}>
      <View style={styles.icon}>
        <Icon color={colors.petrolLight} size={28} strokeWidth={1.5} />
      </View>
      <Text variant="heading" style={styles.center}>
        {title}
      </Text>
      <Text tone="muted" style={[styles.center, styles.description]}>
        {description}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: space.md, paddingVertical: space.xxxl, paddingHorizontal: space.xl },
  icon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.petrolDeep,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: glow.primary,
  },
  center: { textAlign: 'center' },
  description: { maxWidth: 420 },
});
