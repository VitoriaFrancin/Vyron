import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { handleDoseResponse, setupDoseNotifications } from './doseActions';

/** Prepara botões de dose e trata toques em notificações com o app aberto ou em segundo plano. */
export function useNotificationRouting(signedIn: boolean) {
  useEffect(() => {
    if (Platform.OS !== 'android' || !signedIn) return;
    setupDoseNotifications().catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener(async (response) => {
      if (await handleDoseResponse(response)) return;
      const data = response.notification.request.content.data as Record<string, unknown> | undefined;
      const type = data?.type;
      if (type === 'dose' || type === 'medication') router.navigate('/saude');
      else if (type === 'finance') router.navigate('/vencimentos');
      else if (type === 'task' && typeof data?.id === 'string') router.navigate(`/tarefa/${data.id}`);
      else if (type === 'event' && typeof data?.id === 'string') router.navigate(`/evento/${data.id}`);
      else if (type === 'habit' && typeof data?.id === 'string') router.navigate(`/habito/${data.id}`);
    });
    return () => sub.remove();
  }, [signedIn]);
}
