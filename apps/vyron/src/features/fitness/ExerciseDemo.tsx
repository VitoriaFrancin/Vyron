import { Image } from 'expo-image';
import { PlayCircle } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Sheet, Text } from '@/ui/components';
import { colors, radius, space } from '@/ui/tokens';

// Fotos da free-exercise-db (domínio público, Unlicense): início e fim de cada movimento.
const BASE = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/';
const SAFE_ID = /^[A-Za-z0-9_-]{1,80}$/;

/** Alterna as duas fotos (início ↔ fim) como uma animação simples. As duas ficam carregadas para não piscar. */
export function DemoAnimation({ demo, label }: { demo: string; label: string }) {
  const [frame, setFrame] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const t = setInterval(() => setFrame((f) => 1 - f), 1000);
    return () => clearInterval(t);
  }, []);
  if (!SAFE_ID.test(demo)) return null;
  if (failed) return <Text tone="muted">Não foi possível carregar a demonstração. Verifique a internet.</Text>;
  return (
    <View style={styles.frame} accessible accessibilityRole="image" accessibilityLabel={`Demonstração: ${label}`}>
      {[0, 1].map((i) => (
        <Image
          key={i}
          source={{ uri: `${BASE}${demo}/${i}.jpg` }}
          style={[StyleSheet.absoluteFill, { opacity: frame === i ? 1 : 0 }]}
          contentFit="contain"
          cachePolicy="disk"
          transition={0}
          onError={() => setFailed(true)}
        />
      ))}
    </View>
  );
}

/** Botão "Como fazer": abre a animação do exercício num painel. Não aparece se o exercício não tem demonstração. */
export function DemoButton({ exercise }: { exercise: { name: string; demo: string | null } | undefined }) {
  const [open, setOpen] = useState(false);
  if (!exercise?.demo) return null;
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`Como fazer ${exercise.name}`} hitSlop={8} onPress={() => setOpen(true)} style={styles.btn}>
        <PlayCircle color={colors.accent} size={16} />
        <Text variant="caption" style={{ color: colors.accent }}>
          Como fazer
        </Text>
      </Pressable>
      <Sheet visible={open} title={exercise.name} onClose={() => setOpen(false)}>
        {open ? <DemoAnimation demo={exercise.demo} label={exercise.name} /> : null}
        <Text variant="caption" tone="faint">
          Início e fim do movimento, alternando. Fotos: free-exercise-db (domínio público).
        </Text>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  frame: { width: '100%', aspectRatio: 3 / 2, borderRadius: radius.md, overflow: 'hidden', backgroundColor: '#FFFFFF' },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: space.xs },
});
