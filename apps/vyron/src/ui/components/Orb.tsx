import { useEffect, useId, useRef } from 'react';
import { Animated, Easing } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

/**
 * Núcleo do Vyron: esfera petróleo com brilho contido. `active` = respirando (processando);
 * `still` = sem halo (uso pequeno, como na barra de abas).
 */
export function Orb({ size = 120, active = false, still = false }: { size?: number; active?: boolean; still?: boolean }) {
  const r = size / 2;
  const id = useId().replace(/:/g, '');
  const breathe = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!active) {
      breathe.stopAnimation();
      breathe.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breathe, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(breathe, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [active, breathe]);

  return (
    <Animated.View
      accessibilityLabel={active ? 'Vyron processando' : 'Vyron'}
      style={{
        width: size,
        height: size,
        borderRadius: r,
        boxShadow: still ? undefined : '0px 0px 28px rgba(40,197,210,0.22)',
        transform: [{ scale: breathe.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] }) }],
        opacity: breathe.interpolate({ inputRange: [0, 1], outputRange: [1, 0.88] }),
      }}
    >
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={`core${id}`} cx="38%" cy="30%" r="78%">
            <Stop offset="0" stopColor="#D2F6FA" stopOpacity="1" />
            <Stop offset="0.16" stopColor="#6FD6E0" stopOpacity="1" />
            <Stop offset="0.45" stopColor="#0F96A3" stopOpacity="1" />
            <Stop offset="0.8" stopColor="#0A3A42" stopOpacity="1" />
            <Stop offset="1" stopColor="#05141A" stopOpacity="1" />
          </RadialGradient>
          <RadialGradient id={`rim${id}`} cx="50%" cy="50%" r="50%">
            <Stop offset="0.84" stopColor="#28C5D2" stopOpacity="0" />
            <Stop offset="1" stopColor="#28C5D2" stopOpacity="0.35" />
          </RadialGradient>
        </Defs>
        <Circle cx={r} cy={r} r={r} fill={`url(#core${id})`} />
        <Circle cx={r} cy={r} r={r} fill={`url(#rim${id})`} />
      </Svg>
    </Animated.View>
  );
}
