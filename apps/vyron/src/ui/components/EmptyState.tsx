import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { colors, fontSize, space } from '@/ui/tokens';

/** Estado vazio honesto: diz o que vai existir aqui e quando, sem dados de exemplo. */
export function EmptyState({ icon: Icon, title, description }: { icon: LucideIcon; title: string; description: string }) {
  return (
    <View style={styles.wrap} accessible accessibilityLabel={`${title}. ${description}`}>
      <Icon color={colors.accent} size={32} strokeWidth={1.5} />
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.description}>{description}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: space.md, paddingVertical: space.xxxl, paddingHorizontal: space.xl },
  title: { color: colors.text, fontSize: fontSize.lg, fontWeight: '600', textAlign: 'center' },
  description: { color: colors.textMuted, fontSize: fontSize.sm, lineHeight: 20, textAlign: 'center', maxWidth: 420 },
});
