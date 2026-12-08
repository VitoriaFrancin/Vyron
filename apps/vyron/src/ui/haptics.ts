import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

// Vibração curta de confirmação. No navegador não faz nada; falha silenciosa se o aparelho não suportar.
const on = Platform.OS === 'android' || Platform.OS === 'ios';
export const haptic = {
  tap: () => on && Haptics.selectionAsync().catch(() => {}),
  press: () => on && Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}),
  success: () => on && Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}),
  error: () => on && Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {}),
};
