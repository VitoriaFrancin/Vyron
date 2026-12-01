import { View } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import { glow } from '@/ui/tokens';

/** Núcleo do Vyron: esfera luminosa petróleo/ciano. Identidade visual da IA. */
export function Orb({ size = 120 }: { size?: number }) {
  const r = size / 2;
  return (
    <View style={{ width: size, height: size, borderRadius: r, boxShadow: glow.accent }} accessibilityLabel="Vyron">
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id="core" cx="38%" cy="32%" r="75%">
            <Stop offset="0" stopColor="#D9FBFF" stopOpacity="1" />
            <Stop offset="0.18" stopColor="#7FE3F0" stopOpacity="1" />
            <Stop offset="0.45" stopColor="#1B97AB" stopOpacity="1" />
            <Stop offset="0.8" stopColor="#08323C" stopOpacity="1" />
            <Stop offset="1" stopColor="#031014" stopOpacity="1" />
          </RadialGradient>
          <RadialGradient id="rim" cx="50%" cy="50%" r="50%">
            <Stop offset="0.82" stopColor="#2BC4D8" stopOpacity="0" />
            <Stop offset="1" stopColor="#2BC4D8" stopOpacity="0.55" />
          </RadialGradient>
          <RadialGradient id="spark" cx="62%" cy="70%" r="30%">
            <Stop offset="0" stopColor="#B8F3FA" stopOpacity="0.5" />
            <Stop offset="1" stopColor="#B8F3FA" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Circle cx={r} cy={r} r={r} fill="url(#core)" />
        <Circle cx={r} cy={r} r={r} fill="url(#spark)" />
        <Circle cx={r} cy={r} r={r} fill="url(#rim)" />
      </Svg>
    </View>
  );
}
