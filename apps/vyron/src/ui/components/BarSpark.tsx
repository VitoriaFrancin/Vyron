import { View } from 'react-native';

import { colors, radius } from '@/ui/tokens';

/** Mini-gráfico de barras verticais (adesão, hábitos). values de 0 a 1. */
export function BarSpark({ values, height = 48 }: { values: number[]; height?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, height }} accessibilityElementsHidden>
      {values.map((v, i) => (
        <View
          key={i}
          style={{
            width: 5,
            height: Math.max(6, v * height),
            borderRadius: radius.pill,
            backgroundColor: v >= 0.75 ? colors.petrolLight : v >= 0.4 ? colors.primary : colors.surface3,
          }}
        />
      ))}
    </View>
  );
}
