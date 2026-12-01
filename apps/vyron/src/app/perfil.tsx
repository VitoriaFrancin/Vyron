import { displayNameSchema } from '@vyron/core';
import { router } from 'expo-router';
import { ArrowLeft, LogOut } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { useSession } from '@/features/auth/session';
import { NotificationsCard } from '@/features/notifications/NotificationsCard';
import { useProfile, useUpdateDisplayName } from '@/features/profile/useProfile';
import { supabase } from '@/lib/supabase';
import { Button, Card, Screen, Text, TextField } from '@/ui/components';
import { colors } from '@/ui/tokens';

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
      {profile.isError ? <Text tone="danger">Não foi possível carregar o perfil.</Text> : null}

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
          {update.isError ? <Text tone="danger">Não foi possível salvar. Tente novamente.</Text> : null}
          {saved ? <Text tone="success">Salvo.</Text> : null}
          <Button label="Salvar" onPress={save} disabled={!validation.success || unchanged} loading={update.isPending} />
        </Card>
      ) : null}

      <Card title="Conta">
        <Text>{session?.user.email}</Text>
        {profile.data ? (
          <Text variant="label" tone="muted">
            Fuso horário: {profile.data.timezone}
          </Text>
        ) : null}
      </Card>

      <NotificationsCard />

      <Button
        label="Voltar"
        variant="secondary"
        icon={ArrowLeft}
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      />
      <Button label="Sair da conta" variant="danger" icon={LogOut} onPress={() => void supabase.auth.signOut()} />
    </Screen>
  );
}
