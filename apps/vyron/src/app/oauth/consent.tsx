import type { OAuthAuthorizationDetails } from '@supabase/supabase-js';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { supabase } from '@/lib/supabase';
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
        {state.kind === 'login' && <LoginForm onDone={load} />}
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

function LoginForm({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  async function submit() {
    setBusy(true);
    setMessage(null);
    const credentials = { email: email.trim(), password };
    const { data, error } =
      mode === 'signin'
        ? await supabase.auth.signInWithPassword(credentials)
        : await supabase.auth.signUp(credentials);
    setBusy(false);
    if (error) {
      setMessage({ text: error.message, error: true });
    } else if (mode === 'signup' && !data.session) {
      setMessage({ text: 'Conta criada. Confirme pelo link no seu e-mail e depois entre aqui.', error: false });
      setMode('signin');
    } else {
      onDone();
    }
  }

  return (
    <>
      <Text style={styles.title}>{mode === 'signin' ? 'Entrar' : 'Criar conta'}</Text>
      <TextInput
        style={styles.input}
        placeholder="E-mail"
        placeholderTextColor={colors.textMuted}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />
      <TextInput
        style={styles.input}
        placeholder="Senha"
        placeholderTextColor={colors.textMuted}
        secureTextEntry
        autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
        value={password}
        onChangeText={setPassword}
        onSubmitEditing={submit}
      />
      {message && <Text style={message.error ? styles.error : styles.body}>{message.text}</Text>}
      <Button
        label={busy ? 'Aguarde…' : mode === 'signin' ? 'Entrar' : 'Criar conta'}
        onPress={submit}
        disabled={busy || email.trim() === '' || password.length < 8}
      />
      <Pressable onPress={() => setMode(mode === 'signin' ? 'signup' : 'signin')}>
        <Text style={styles.link}>{mode === 'signin' ? 'Ainda não tenho conta' : 'Já tenho conta'}</Text>
      </Pressable>
    </>
  );
}

function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        variant === 'primary' ? styles.buttonPrimary : styles.buttonSecondary,
        (pressed || disabled) && { opacity: disabled ? 0.4 : 0.8 },
      ]}
    >
      <Text style={styles.buttonLabel}>{label}</Text>
    </Pressable>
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
  link: { color: colors.primary, fontSize: fontSize.sm, textAlign: 'center', paddingVertical: space.sm },
  input: {
    backgroundColor: colors.surface2,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    color: colors.text,
    fontSize: fontSize.md,
    paddingHorizontal: space.md,
    paddingVertical: space.md,
  },
  row: { flexDirection: 'row', gap: space.md, justifyContent: 'flex-end' },
  button: { borderRadius: radius.md, paddingHorizontal: space.xl, paddingVertical: space.md, alignItems: 'center' },
  buttonPrimary: { backgroundColor: colors.primary },
  buttonSecondary: { backgroundColor: colors.surface2, borderColor: colors.border, borderWidth: 1 },
  buttonLabel: { color: colors.text, fontSize: fontSize.md, fontWeight: '600' },
});
