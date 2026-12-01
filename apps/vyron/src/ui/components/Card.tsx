import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { colors, glow, radius, space } from '@/ui/tokens';

import { Text } from './Text';

/** Cartão grafite. `highlight` = borda petróleo com brilho (item selecionado, ação da IA). */
export function Card({ title, right, highlight = false, children, style }: {
  title?: string;
  right?: ReactNode;
  highlight?: boolean;
  children: ReactNode;
  style?: ViewStyle;
}) {
  return (
    <View style={[styles.card, highlight && styles.highlight, style]}>
      {title || right ? (
        <View style={styles.header}>
          {title ? <Text variant="overline" tone="muted">{title}</Text> : <View />}
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface1,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: space.lg,
    gap: space.md,
    boxShadow: glow.card,
  },
  highlight: { borderColor: colors.borderStrong, boxShadow: `${glow.card}, 0px 0px 24px rgba(43,196,216,0.12)` },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
