import { reloadAppAsync } from 'expo';
import * as SecureStore from 'expo-secure-store';
import { Appearance, Platform } from 'react-native';

/**
 * Tema do app. As cores são resolvidas UMA vez, quando o app abre (os estilos são criados nesse momento),
 * por isso a leitura é síncrona e trocar o tema recarrega o app.
 * Claro é o padrão ("normal"); escuro é o noturno; "sistema" segue o celular.
 */
export type ThemeMode = 'light' | 'dark' | 'system';
const KEY = 'vyron.theme';

function read(): ThemeMode {
  try {
    const v = Platform.OS === 'web' ? globalThis.localStorage?.getItem(KEY) : SecureStore.getItem(KEY);
    return v === 'dark' || v === 'system' || v === 'light' ? v : 'light';
  } catch {
    return 'light';
  }
}

export const themeMode: ThemeMode = read();
export const scheme: 'light' | 'dark' = themeMode === 'system' ? (Appearance.getColorScheme() === 'dark' ? 'dark' : 'light') : themeMode;
export const isDark = scheme === 'dark';

/** Salva a escolha e recarrega o app para aplicar as novas cores. */
export async function setThemeMode(mode: ThemeMode) {
  if (Platform.OS === 'web') {
    globalThis.localStorage?.setItem(KEY, mode);
    globalThis.location?.reload();
    return;
  }
  SecureStore.setItem(KEY, mode);
  await reloadAppAsync('Tema alterado');
}
