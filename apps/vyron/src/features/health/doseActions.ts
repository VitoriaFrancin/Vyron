// Botões "Tomei" / "Pular" nas notificações de remédio (Android).
// Este módulo precisa ser importado cedo (no _layout raiz): a tarefa em segundo plano é definida no escopo do módulo,
// porque com o app fechado o Android carrega o JS só para executar a tarefa.
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';

const URL = `${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/dose-action`;
const KEY = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';
export const DOSE_TASK = 'vyron-dose-action';
export const CHANNEL_MEDS = 'remedios';

type DosePayload = { doseId: string; token: string };

function payloadOf(data: unknown): DosePayload | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  if (typeof d.doseId === 'string' && typeof d.token === 'string') return { doseId: d.doseId, token: d.token };
  for (const k of ['dataString', 'body']) {
    if (typeof d[k] === 'string') {
      try {
        const inner = payloadOf(JSON.parse(d[k] as string));
        if (inner) return inner;
      } catch {
        // ignora
      }
    }
  }
  return null;
}

/** Envia a decisão ao servidor e tira a notificação da bandeja. */
export async function handleDoseResponse(response: Notifications.NotificationResponse): Promise<boolean> {
  const action = response.actionIdentifier === 'take' ? 'taken' : response.actionIdentifier === 'skip' ? 'skipped' : null;
  if (!action) return false;
  const p = payloadOf(response.notification.request.content.data);
  if (!p) return false;
  try {
    const res = await fetch(URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: KEY },
      body: JSON.stringify({ dose_id: p.doseId, token: p.token, action }),
    });
    if (res.ok) await Notifications.dismissNotificationAsync(response.notification.request.identifier);
    return res.ok;
  } catch {
    return false; // sem rede: a notificação fica, e dá para marcar no app
  }
}

TaskManager.defineTask<Notifications.NotificationTaskPayload>(DOSE_TASK, async ({ data }) => {
  if (data && 'actionIdentifier' in data) await handleDoseResponse(data);
});

/** Canal, categoria com botões e tarefa em segundo plano. Idempotente; chamar ao abrir o app. */
export async function setupDoseNotifications() {
  await Notifications.setNotificationChannelAsync(CHANNEL_MEDS, {
    name: 'Remédios',
    description: 'Horário das doses e aviso de recompra.',
    importance: Notifications.AndroidImportance.MAX,
    lightColor: '#2BC4D8',
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
  });
  await Notifications.setNotificationCategoryAsync('dose', [
    { identifier: 'take', buttonTitle: 'Tomei', options: { opensAppToForeground: false } },
    { identifier: 'skip', buttonTitle: 'Pular', options: { opensAppToForeground: false } },
  ]);
  if (!(await TaskManager.isTaskRegisteredAsync(DOSE_TASK))) await Notifications.registerTaskAsync(DOSE_TASK);
}
