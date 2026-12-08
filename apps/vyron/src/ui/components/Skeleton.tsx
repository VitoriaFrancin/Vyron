import { useEffect, useRef } from 'react';
import { Animated, type DimensionValue, StyleSheet, View } from 'react-native';

import { colors, radius, space } from '@/ui/tokens';

/** Bloco de carregamento com pulsação leve (no lugar de "rodinhas" em listas e cards). */
export function Skeleton({ width = '100%', height = 16, round = false }: { width?: DimensionValue; height?: number; round?: boolean }) {
  const pulse = useRef(new Animated.Value(0.45)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.85, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.45, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return <Animated.View style={{ width, height, borderRadius: round ? height / 2 : radius.sm, backgroundColor: colors.surface3, opacity: pulse }} />;
}

/** Cartão inteiro em carregamento: título + linhas. */
export function SkeletonCard({ lines = 3 }: { lines?: number }) {
  return (
    <View accessibilityLabel="Carregando" style={styles.card}>
      <Skeleton width="40%" height={12} />
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} width={i === lines - 1 ? '60%' : '100%'} height={18} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface1, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: space.lg, gap: space.md },
});
