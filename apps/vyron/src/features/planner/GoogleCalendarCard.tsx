import { isGoogleIcalUrl } from '@vyron/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw, Unplug } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Linking, Platform, View } from 'react-native';

import { supabase } from '@/lib/supabase';
import { Button, Card, Text, TextField } from '@/ui/components';
import { space } from '@/ui/tokens';

type Feed = { id: string; name: string; last_synced_at: string | null; last_error: string | null };

function useFeeds() {
  return useQuery({
    queryKey: ['calendar_feeds'],
    queryFn: async (): Promise<Feed[]> => {
      const { data, error } = await supabase.from('calendar_feeds').select('id, name, last_synced_at, last_error').order('created_at');
      if (error) throw error;
      return data as Feed[];
    },
  });
}

/** Conexão (somente leitura) com o Google Calendar pelo endereço secreto iCal. */
export function GoogleCalendarCard() {
  const qc = useQueryClient();
  const feeds = useFeeds();
  const [url, setUrl] = useState('');
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['calendar_feeds'] });
    void qc.invalidateQueries({ queryKey: ['events'] });
  };

  const sync = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.functions.invoke('calendar-sync', { method: 'POST' });
      if (error) throw error;
    },
    onSettled: refresh,
  });
  const add = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('calendar_feeds').insert({ name: 'Google Calendar', ical_url: url.trim() });
      if (error) throw error;
    },
    onSuccess: () => {
      setUrl('');
      sync.mutate();
    },
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('calendar_feeds').delete().eq('id', id);
      if (error) throw error;
    },
    onSettled: refresh,
  });

  function confirmRemove(id: string) {
    const msg = 'Desconectar o Google Calendar? Os eventos importados saem do Vyron (nada muda no Google).';
    if (Platform.OS === 'web') {
      if (window.confirm(msg)) remove.mutate(id);
    } else {
      Alert.alert('Desconectar', msg, [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Desconectar', style: 'destructive', onPress: () => remove.mutate(id) },
      ]);
    }
  }

  const feed = feeds.data?.[0];
  const valid = isGoogleIcalUrl(url);

  return (
    <Card title="Google Calendar">
      {feed ? (
        <>
          <Text>Conectado · somente leitura</Text>
          <Text variant="caption" tone={feed.last_error ? 'danger' : 'muted'}>
            {feed.last_error
              ? `Erro na última sincronização: ${feed.last_error}`
              : feed.last_synced_at
                ? `Sincronizado em ${new Date(feed.last_synced_at).toLocaleString('pt-BR')}. Atualiza sozinho a cada hora.`
                : 'Aguardando a primeira sincronização.'}
          </Text>
          {sync.isError ? <Text tone="danger">Não foi possível sincronizar agora.</Text> : null}
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <View style={{ flex: 1 }}>
              <Button compact variant="secondary" icon={RefreshCw} label="Sincronizar agora" loading={sync.isPending} onPress={() => sync.mutate()} />
            </View>
            <Button compact variant="danger" icon={Unplug} label="Desconectar" loading={remove.isPending} onPress={() => confirmRemove(feed.id)} />
          </View>
        </>
      ) : (
        <>
          <Text tone="muted">
            Veja seus compromissos do Google aqui. No computador, abra o Google Calendar → Configurações → sua agenda → “Integrar agenda” → copie o
            “Endereço secreto no formato iCal” e cole abaixo.
          </Text>
          <Text variant="caption" tone="faint">
            Esse endereço dá acesso de leitura à sua agenda: só o app o vê; o Claude não. Se vazar, redefina-o no Google.
          </Text>
          <Button compact variant="ghost" label="Abrir configurações do Google Calendar" onPress={() => void Linking.openURL('https://calendar.google.com/calendar/r/settings')} />
          <TextField
            label="Endereço secreto iCal"
            value={url}
            onChangeText={setUrl}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="https://calendar.google.com/calendar/ical/…/basic.ics"
            error={url && !valid ? 'Cole o endereço secreto iCal (termina em .ics).' : null}
          />
          {add.isError ? <Text tone="danger">Não foi possível conectar.</Text> : null}
          <Button label="Conectar" disabled={!valid} loading={add.isPending || sync.isPending} onPress={() => add.mutate()} />
        </>
      )}
    </Card>
  );
}
