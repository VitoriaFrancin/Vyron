import { Platform, StyleSheet, Text as RNText, type TextProps } from 'react-native';

import { colors, fonts, fontSize, MAX_FONT_SCALE } from '@/ui/tokens';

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
  return <RNText maxFontSizeMultiplier={MAX_FONT_SCALE} {...props} style={[styles.base, styles[variant], { color: toneColor[tone] }, style]} />;
}

// Sora tem ascendentes/acentos altos: com lineHeight apertado o Android corta o topo ("Ç", "Á") e o fim das letras.
// Por isso nenhuma variante fica abaixo de 1.2 e o Android não soma o espaço extra da fonte (includeFontPadding).
// flexShrink: 1 faz o texto quebrar linha dentro de linhas (row) em vez de vazar para fora do cartão.
const styles = StyleSheet.create({
  base: { flexShrink: 1, ...(Platform.OS === 'android' ? { includeFontPadding: false } : null) },
  hero: { fontFamily: fonts.light, fontSize: fontSize.hero, letterSpacing: -1, lineHeight: Math.round(fontSize.hero * 1.2) },
  display: { fontFamily: fonts.regular, fontSize: fontSize.display, letterSpacing: -0.6, lineHeight: Math.round(fontSize.display * 1.25) },
  title: { fontFamily: fonts.medium, fontSize: fontSize.xl, letterSpacing: -0.3, lineHeight: Math.round(fontSize.xl * 1.3) },
  heading: { fontFamily: fonts.medium, fontSize: fontSize.lg, letterSpacing: -0.2, lineHeight: Math.round(fontSize.lg * 1.35) },
  body: { fontFamily: fonts.regular, fontSize: fontSize.md, lineHeight: Math.round(fontSize.md * 1.45) },
  label: { fontFamily: fonts.medium, fontSize: fontSize.sm, lineHeight: Math.round(fontSize.sm * 1.4) },
  caption: { fontFamily: fonts.regular, fontSize: fontSize.xs, lineHeight: Math.round(fontSize.xs * 1.45) },
  overline: { fontFamily: fonts.semibold, fontSize: 11, lineHeight: 16, letterSpacing: 1, textTransform: 'uppercase' },
  serif: { fontFamily: fonts.serifItalic, fontSize: fontSize.xl + 4, lineHeight: Math.round((fontSize.xl + 4) * 1.25) },
});
