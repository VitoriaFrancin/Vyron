import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { supabase } from '@/lib/supabase';

// Canal de alta prioridade para pedidos de confirmação (ações propostas pela IA).
export const CHANNEL_CONFIRMATIONS = 'confirmacoes';

export type PushStatus =
  | { kind: 'unsupported' }
  | { kind: 'denied' }
  | { kind: 'not-configured'; detail: string }
  | { kind: 'registered' };

// Mostrar notificações mesmo com o app aberto.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

async function ensureChannels() {
  await Notifications.setNotificationChannelAsync(CHANNEL_CONFIRMATIONS, {
    name: 'Confirmações do Vyron',
    description: 'Ações propostas pela IA que precisam da sua aprovação.',
    importance: Notifications.AndroidImportance.HIGH,
    lightColor: '#2BC4D8',
  });
  await Notifications.setNotificationChannelAsync('lembretes', {
    name: 'Lembretes',
    description: 'Lembretes de tarefas e compromissos.',
    importance: Notifications.AndroidImportance.HIGH,
    lightColor: '#4FB3C4',
  });
}

export async function currentPermission(): Promise<'granted' | 'denied' | 'undetermined'> {
  if (Platform.OS !== 'android') return 'denied';
  const { status } = await Notifications.getPermissionsAsync();
  return status;
}

/**
 * Pede permissão (Android 13+), obtém o token FCM do aparelho e registra no banco.
 * Só é chamado quando a usuária toca em "Ativar notificações" — nunca no primeiro uso.
 */
export async function enablePush(): Promise<PushStatus> {
  if (Platform.OS !== 'android') return { kind: 'unsupported' };
  await ensureChannels();
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== 'granted') return { kind: 'denied' };

  let token: string;
  try {
    token = (await Notifications.getDevicePushTokenAsync()).data as string;
  } catch (e) {
    // Sem google-services.json no build o Android não consegue gerar o token FCM.
    return { kind: 'not-configured', detail: e instanceof Error ? e.message : String(e) };
  }

  const { error } = await supabase
    .from('push_tokens')
    .upsert({ platform: 'android', token, last_seen_at: new Date().toISOString() }, { onConflict: 'user_id,token' });
  if (error) throw error;
  return { kind: 'registered' };
}

/** Pede ao servidor uma notificação de teste para os aparelhos da usuária. */
export async function sendTestPush(): Promise<{ sent: number; failed: number }> {
  const { data, error } = await supabase.functions.invoke<{ sent: number; failed: number }>('push-test', { method: 'POST' });
  if (error) throw error;
  return data ?? { sent: 0, failed: 0 };
}
