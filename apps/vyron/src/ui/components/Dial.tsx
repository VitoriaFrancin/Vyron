import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';

import { colors } from '@/ui/tokens';

/** Anel de marcações (como o mostrador de calorias da referência). progress de 0 a 1. */
export function Dial({ progress, size = 220, ticks = 72, children }: {
  progress: number;
  size?: number;
  ticks?: number;
  children?: ReactNode;
}) {
  const c = size / 2;
  const outer = c - 4;
  const filled = Math.round(Math.max(0, Math.min(1, progress)) * ticks);
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        {Array.from({ length: ticks }, (_, i) => {
          const a = (i / ticks) * Math.PI * 2 - Math.PI / 2;
          const on = i < filled;
          const len = on ? 16 : 10;
          return (
            <Line
              key={i}
              x1={c + Math.cos(a) * (outer - len)}
              y1={c + Math.sin(a) * (outer - len)}
              x2={c + Math.cos(a) * outer}
              y2={c + Math.sin(a) * outer}
              stroke={on ? (i === filled - 1 ? colors.accent : colors.petrolLight) : 'rgba(255,255,255,0.12)'}
              strokeWidth={on ? 2.5 : 2}
              strokeLinecap="round"
            />
          );
        })}
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({ center: { alignItems: 'center', justifyContent: 'center' } });
