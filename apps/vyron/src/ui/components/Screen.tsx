import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, space } from '@/ui/tokens';

import { Text } from './Text';

/** Tela padrão: título grande, rolagem e espaço para a barra flutuante no rodapé. */
export function Screen({ title, subtitle, right, children }: {
  title?: string;
  subtitle?: string;
  right?: ReactNode;
  children: ReactNode;
}) {
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {title ? (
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
  content: { padding: space.lg, paddingBottom: 120, gap: space.lg, width: '100%', maxWidth: 960, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: space.md },
  titles: { flex: 1, gap: space.xs },
});
