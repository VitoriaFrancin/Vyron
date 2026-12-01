import { StyleSheet, Text as RNText, type TextProps } from 'react-native';

import { colors, fonts, fontSize } from '@/ui/tokens';

export type TextVariant = 'hero' | 'display' | 'title' | 'heading' | 'body' | 'label' | 'caption' | 'overline' | 'serif';
type Tone = 'default' | 'muted' | 'faint' | 'accent' | 'petrol' | 'danger' | 'success';

const toneColor: Record<Tone, string> = {
  default: colors.text,
  muted: colors.textMuted,
  faint: colors.textFaint,
  accent: colors.accent,
  petrol: colors.petrolLight,
  danger: colors.danger,
  success: colors.success,
};

/** Texto com tipografia do Vyron. Sempre usar no lugar do Text puro. */
export function Text({ variant = 'body', tone = 'default', style, ...props }: TextProps & { variant?: TextVariant; tone?: Tone }) {
  return <RNText {...props} style={[styles[variant], { color: toneColor[tone] }, style]} />;
}

const styles = StyleSheet.create({
  hero: { fontFamily: fonts.light, fontSize: fontSize.hero, letterSpacing: -2, lineHeight: fontSize.hero * 1.05 },
  display: { fontFamily: fonts.regular, fontSize: fontSize.display, letterSpacing: -1.5, lineHeight: fontSize.display * 1.1 },
  title: { fontFamily: fonts.medium, fontSize: fontSize.xl, letterSpacing: -0.5, lineHeight: fontSize.xl * 1.25 },
  heading: { fontFamily: fonts.medium, fontSize: fontSize.lg, letterSpacing: -0.3, lineHeight: fontSize.lg * 1.3 },
  body: { fontFamily: fonts.regular, fontSize: fontSize.md, lineHeight: fontSize.md * 1.45 },
  label: { fontFamily: fonts.medium, fontSize: fontSize.sm, lineHeight: fontSize.sm * 1.4 },
  caption: { fontFamily: fonts.regular, fontSize: fontSize.xs, lineHeight: fontSize.xs * 1.4 },
  overline: { fontFamily: fonts.semibold, fontSize: 11, letterSpacing: 1.2, textTransform: 'uppercase' },
  serif: { fontFamily: fonts.serifItalic, fontSize: fontSize.xl + 4, lineHeight: (fontSize.xl + 4) * 1.15 },
});
