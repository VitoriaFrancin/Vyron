// Web: sem notificações push; os botões de dose existem só no Android.
export const DOSE_TASK = 'vyron-dose-action';
export const CHANNEL_MEDS = 'remedios';
export async function handleDoseResponse(): Promise<boolean> {
  return false;
}
export async function setupDoseNotifications() {}
