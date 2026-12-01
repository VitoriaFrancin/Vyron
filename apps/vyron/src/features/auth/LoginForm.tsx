import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { supabase } from '@/lib/supabase';
import { Button, TextField } from '@/ui/components';
import { colors, fontSize } from '@/ui/tokens';

// Só entrar: o cadastro público fica desligado (uso pessoal). Contas novas são criadas pelo painel.
export function LoginForm({ onSignedIn }: { onSignedIn?: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSubmit = email.trim() !== '' && password.length >= 6 && !busy;

  async function submit() {
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (authError) {
      setError(authError.message === 'Invalid login credentials' ? 'E-mail ou senha incorretos.' : authError.message);
      return;
    }
    onSignedIn?.();
  }

  return (
    <>
      <Text style={styles.title}>Entrar</Text>
      <TextField
        label="E-mail"
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        value={email}
        onChangeText={setEmail}
      />
      <TextField
        label="Senha"
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        value={password}
        onChangeText={setPassword}
        onSubmitEditing={submit}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button label="Entrar" onPress={submit} disabled={!canSubmit} loading={busy} />
    </>
  );
}

const styles = StyleSheet.create({
  title: { color: colors.text, fontSize: fontSize.xl, fontWeight: '600' },
  error: { color: colors.danger, fontSize: fontSize.sm },
});
