import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { haptic } from '@/ui/haptics';
import { colors, radius, space } from '@/ui/tokens';

import { Text } from './Text';

/**
 * Linha de lista: ícone, título e detalhe (cada um em 1 linha, com reticências) e valor à direita que nunca
 * encolhe nem invade o texto. Use em contas, cartões, lançamentos e menus.
 */
export function ListRow({ icon: Icon, iconColor = colors.petrolLight, title, titleLines = 1, subtitle, value, valueTone = 'default', chevron = false, onPress, right }: {
  icon?: LucideIcon;
  iconColor?: string;
  title: string;
  /** Linhas do título antes das reticências (nomes longos de cartão: 2). */
  titleLines?: number;
  subtitle?: string | null;
  value?: string;
  valueTone?: 'default' | 'success' | 'danger' | 'muted';
  chevron?: boolean;
  onPress?: () => void;
  right?: ReactNode;
}) {
  const body = (
    <>
      {Icon ? (
        <View style={styles.icon}>
          <Icon color={iconColor} size={18} />
        </View>
      ) : null}
      <View style={styles.texts}>
        <Text numberOfLines={titleLines}>{title}</Text>
        {subtitle ? (
          <Text variant="caption" tone="faint" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text variant="label" tone={valueTone} style={styles.value} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {right}
      {chevron ? <ChevronRight color={colors.textFaint} size={16} /> : null}
    </>
  );
  if (!onPress) return <View style={styles.row}>{body}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52, paddingVertical: 6 },
  icon: { width: 36, height: 36, borderRadius: radius.pill, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' },
  texts: { flex: 1, minWidth: 0, gap: 2 },
  value: { flexShrink: 0, fontSize: 15 },
});
