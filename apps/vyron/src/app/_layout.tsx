import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { SessionProvider, useSession } from '@/features/auth/session';
// Importado cedo de propósito: define a tarefa dos botões "Tomei/Pular" (roda mesmo com o app fechado).
import '@/features/health/doseActions';
import { useNotificationRouting } from '@/features/health/useNotificationRouting';
import { ToastProvider } from '@/ui/components';
import { fontAssets } from '@/ui/fonts';
import { isDark } from '@/ui/theme';
import { colors } from '@/ui/tokens';

function RootNavigator() {
  const { session, loading } = useSession();
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  useNotificationRouting(session !== null);

  // Sem fonte (erro de carregamento) o app segue com a fonte do sistema; nunca trava.
  if (loading || (!fontsLoaded && !fontError)) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  const signedIn = session !== null;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'slide_from_right', animationDuration: 220 }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="perfil" options={{ presentation: 'modal' }} />
        <Stack.Screen name="tarefa/[id]" />
        <Stack.Screen name="evento/[id]" />
        <Stack.Screen name="agenda" />
        <Stack.Screen name="projetos" />
        <Stack.Screen name="permissoes" />
        <Stack.Screen name="habitos" />
        <Stack.Screen name="habito/[id]" />
        <Stack.Screen name="rotinas" />
        <Stack.Screen name="rotina/[id]" />
        <Stack.Screen name="contas" />
        <Stack.Screen name="lancamento" />
        <Stack.Screen name="lancamentos" />
        <Stack.Screen name="orcamentos" />
        <Stack.Screen name="cartao/[id]" />
        <Stack.Screen name="vencimentos" />
        <Stack.Screen name="recorrencias" />
        <Stack.Screen name="metas" />
        <Stack.Screen name="importar" />
        <Stack.Screen name="relatorios" />
        <Stack.Screen name="contas-anuais" />
        <Stack.Screen name="posso-comprar" />
        <Stack.Screen name="remedio/[id]" />
        <Stack.Screen name="treinos" />
        <Stack.Screen name="ficha/[id]" />
        <Stack.Screen name="treino/[id]" />
        <Stack.Screen name="exercicio/[id]" />
        <Stack.Screen name="alimentacao" />
        <Stack.Screen name="alimento" />
        <Stack.Screen name="plano" />
        <Stack.Screen name="nutricao-semana" />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="(auth)/login" />
      </Stack.Protected>
      {/* Autorização do conector do Claude: tem login próprio e funciona logada ou não. */}
      <Stack.Screen name="oauth/consent" />
    </Stack>
  );
}

export default function RootLayout() {
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 60_000 } } }));
  return (
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <ToastProvider>
          <StatusBar style={isDark ? 'light' : 'dark'} />
          <RootNavigator />
        </ToastProvider>
      </SessionProvider>
    </QueryClientProvider>
  );
}
