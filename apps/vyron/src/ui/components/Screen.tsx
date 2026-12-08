import { router, useSegments } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, space } from '@/ui/tokens';

import { IconButton } from './IconButton';
import { Text } from './Text';

/**
 * Tela padrão. Nas abas: título grande. Nas telas abertas a partir delas: botão voltar no topo (ao alcance e
 * previsível, como em apps nativos) e título menor. Rolagem com espaço para a barra de abas.
 */
export function Screen({ title, subtitle, right, children, fallback = '/' }: {
  title?: string;
  subtitle?: string;
  right?: ReactNode;
  children: ReactNode;
  /** Para onde voltar quando a tela foi aberta direto (link, recarregar no navegador). */
  fallback?: string;
}) {
  const segments = useSegments();
  const isTab = segments[0] === '(tabs)';
  const back = () => (router.canGoBack() ? router.back() : router.replace(fallback as never));
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        {!isTab ? (
          <View style={styles.nav}>
            <IconButton icon={ChevronLeft} label="Voltar" onPress={back} size={40} variant="ghost" />
            <View style={{ flex: 1 }}>
              {subtitle ? (
                <Text variant="caption" tone="muted" numberOfLines={1}>
                  {subtitle}
                </Text>
              ) : null}
              {title ? (
                <Text variant="heading" accessibilityRole="header" numberOfLines={2}>
                  {title}
                </Text>
              ) : null}
            </View>
            {right}
          </View>
        ) : title ? (
          <View style={styles.header}>
            <View style={styles.titles}>
              {subtitle ? (
                <Text variant="label" tone="muted">
                  {subtitle}
                </Text>
              ) : null}
              <Text variant="display" accessibilityRole="header">
                {title}
              </Text>
            </View>
            {right}
          </View>
        ) : null}
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  // paddingBottom deixa o conteúdo livre da barra de abas flutuante
  content: { padding: space.lg, paddingBottom: 120, gap: space.lg, width: '100%', maxWidth: 640, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: space.md, paddingTop: space.sm },
  nav: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginLeft: -space.sm, minHeight: 48 },
  titles: { flex: 1, gap: space.xs },
});
