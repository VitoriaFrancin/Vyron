import type { ComponentProps } from 'react';
import { Platform, TextInput as RNTextInput } from 'react-native';

import { MAX_FONT_SCALE } from '@/ui/tokens';

/** TextInput com o mesmo limite de escala de fonte e sem o espaço extra da fonte no Android. */
export function TextInput({ style, ...props }: ComponentProps<typeof RNTextInput>) {
  return (
    <RNTextInput
      maxFontSizeMultiplier={MAX_FONT_SCALE}
      {...props}
      style={[
        Platform.OS === 'android' ? { includeFontPadding: false, textAlignVertical: props.multiline ? 'top' : 'center' } : null,
        // web: sem o retângulo de foco do navegador; o campo já fica dentro de uma moldura própria
        Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null,
        style,
      ]}
    />
  );
}
