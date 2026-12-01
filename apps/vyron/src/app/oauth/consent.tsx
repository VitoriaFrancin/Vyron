import type { OAuthAuthorizationDetails } from '@supabase/supabase-js';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LoginForm } from '@/features/auth/LoginForm';
import { supabase } from '@/lib/supabase';
import { Button } from '@/ui/components';
import { colors, fontSize, radius, space } from '@/ui/tokens';

// Página de autorização OAuth do Vyron. O Supabase redireciona para cá quando o Claude
// pede acesso (conector MCP). Login → mostra quem está pedindo → Autorizar ou Negar.

type State =
  | { kind: 'loading' }
  | { kind: 'login' }
  | { kind: 'consent'; details: OAuthAuthorizationDetails }
  | { kind: 'redirecting' }
  | { kind: 'error'; message: string };

function goTo(url: string) {
  if (Platform.OS === 'web') window.location.assign(url);
}

export default function OAuthConsentScreen() {
  const { authorization_id: authorizationId } = useLocalSearchParams<{ authorization_id?: string }>();
  const [state, setState] = useState<State>({ kind: 'loading' });

  const load = useCallback(async () => {
    if (!authorizationId) {
      setState({ kind: 'error', message: 'Pedido de autorização inválido: falta o authorization_id.' });
      return;
    }
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      setState({ kind: 'login' });
      return;
    }
    const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(authorizationId);
    if (error || !data) {
      setState({ kind: 'error', message: error?.message ?? 'Pedido de autorização não encontrado ou expirado.' });
    } else if ('authorization_id' in data) {
      setState({ kind: 'consent', details: data });
    } else {
      setState({ kind: 'redirecting' });
      goTo(data.redirect_url);
    }
  }, [authorizationId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function decide(approve: boolean) {
    if (!authorizationId) return;
    setState({ kind: 'loading' });
    const options = { skipBrowserRedirect: true };
    const { data, error } = approve
      ? await supabase.auth.oauth.approveAuthorization(authorizationId, options)
      : await supabase.auth.oauth.denyAuthorization(authorizationId, options);
    if (error || !data) {
      setState({ kind: 'error', message: error?.message ?? 'Não foi possível registrar sua decisão.' });
      return;
    }
    setState({ kind: 'redirecting' });
    goTo(data.redirect_url);
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.card}>
        <Text style={styles.brand}>VYRON</Text>
        {state.kind === 'loading' && <ActivityIndicator color={colors.accent} />}
        {state.kind === 'redirecting' && <Text style={styles.body}>Voltando para o aplicativo…</Text>}
        {state.kind === 'error' && <Text style={styles.error}>{state.message}</Text>}
        {state.kind === 'login' && <LoginForm onSignedIn={load} />}
        {state.kind === 'consent' && (
          <>
            <Text style={styles.title}>Autorizar {state.details.client.name}?</Text>
            <Text style={styles.body}>
              {state.details.client.name} poderá consultar e registrar informações no seu Vyron, como{' '}
              {state.details.user.email}. Ações financeiras e de saúde continuam exigindo sua confirmação no app.
            </Text>
            <Text style={styles.meta}>Retorno para: {state.details.redirect_uri}</Text>
            {state.details.scope.trim() !== '' && <Text style={styles.meta}>Permissões: {state.details.scope}</Text>}
            <View style={styles.row}>
              <Button label="Negar" variant="secondary" onPress={() => decide(false)} />
              <Button label="Autorizar" onPress={() => decide(true)} />
            </View>
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg, justifyContent: 'center', padding: space.lg },
  card: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    backgroundColor: colors.surface1,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: space.xl,
    gap: space.md,
  },
  brand: { color: colors.accent, fontSize: fontSize.lg, fontWeight: '700', letterSpacing: 6 },
  title: { color: colors.text, fontSize: fontSize.xl, fontWeight: '600' },
  body: { color: colors.textMuted, fontSize: fontSize.sm, lineHeight: 20 },
  meta: { color: colors.textMuted, fontSize: fontSize.xs },
  error: { color: colors.danger, fontSize: fontSize.sm },
  row: { flexDirection: 'row', gap: space.md, justifyContent: 'flex-end' },
});
