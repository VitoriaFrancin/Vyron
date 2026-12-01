import { displayNameSchema } from '@vyron/core';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';

import { useSession } from '@/features/auth/session';
import { useProfile, useUpdateDisplayName } from '@/features/profile/useProfile';
import { supabase } from '@/lib/supabase';
import { Button, Card, Screen, TextField } from '@/ui/components';
import { colors, fontSize } from '@/ui/tokens';

export default function PerfilScreen() {
  const { session } = useSession();
  const profile = useProfile();
  const update = useUpdateDisplayName();
  const [name, setName] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (profile.data?.display_name) setName(profile.data.display_name);
  }, [profile.data?.display_name]);

  const validation = displayNameSchema.safeParse(name);
  const unchanged = validation.success && validation.data === (profile.data?.display_name ?? '');

  function save() {
    if (!profile.data || !validation.success) return;
    setSaved(false);
    update.mutate({ id: profile.data.id, name }, { onSuccess: () => setSaved(true) });
  }

  return (
    <Screen title="Perfil">
      {profile.isPending ? <ActivityIndicator color={colors.accent} /> : null}
      {profile.isError ? <Text style={styles.error}>Não foi possível carregar o perfil.</Text> : null}

      {profile.data ? (
        <Card>
          <TextField
            label="Como o Vyron deve te chamar"
            value={name}
            onChangeText={(value) => {
              setName(value);
              setSaved(false);
            }}
            error={name !== '' && !validation.success ? validation.error.issues[0]?.message : null}
            autoCapitalize="words"
            maxLength={80}
          />
          {update.isError ? <Text style={styles.error}>Não foi possível salvar. Tente novamente.</Text> : null}
          {saved ? <Text style={styles.ok}>Salvo.</Text> : null}
          <Button label="Salvar" onPress={save} disabled={!validation.success || unchanged} loading={update.isPending} />
        </Card>
      ) : null}

      <Card title="Conta">
        <Text style={styles.body}>{session?.user.email}</Text>
        {profile.data ? <Text style={styles.muted}>Fuso horário: {profile.data.timezone}</Text> : null}
      </Card>

      <Button label="Voltar" variant="secondary" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      <Button label="Sair da conta" variant="danger" onPress={() => void supabase.auth.signOut()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { color: colors.text, fontSize: fontSize.md },
  muted: { color: colors.textMuted, fontSize: fontSize.sm },
  error: { color: colors.danger, fontSize: fontSize.sm },
  ok: { color: colors.success, fontSize: fontSize.sm },
});
