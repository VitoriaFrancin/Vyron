import AsyncStorage from '@react-native-async-storage/async-storage';
import { splitChunks } from '@vyron/core';
import * as SecureStore from 'expo-secure-store';

// Armazenamento da sessão no Android: criptografado pelo Keystore (expo-secure-store).
// A sessão pode passar do limite seguro por item (~2 KB), então é gravada em pedaços.
const CHUNK = 1800;
const countKey = (key: string) => `${key}.n`;
const partKey = (key: string, i: number) => `${key}.${i}`;

async function readCount(key: string): Promise<number> {
  const raw = await SecureStore.getItemAsync(countKey(key));
  const n = raw === null ? 0 : Number(raw);
  return Number.isInteger(n) && n > 0 ? n : 0;
}

async function removeParts(key: string, from: number, to: number) {
  for (let i = from; i < to; i++) await SecureStore.deleteItemAsync(partKey(key, i));
}

export const secureSessionStorage = {
  async getItem(key: string): Promise<string | null> {
    const n = await readCount(key);
    if (n === 0) {
      // Migração única: sessões antigas ficavam no AsyncStorage (sem criptografia).
      const legacy = await AsyncStorage.getItem(key);
      if (legacy !== null) {
        await secureSessionStorage.setItem(key, legacy);
        await AsyncStorage.removeItem(key);
      }
      return legacy;
    }
    const parts: string[] = [];
    for (let i = 0; i < n; i++) {
      const part = await SecureStore.getItemAsync(partKey(key, i));
      if (part === null) return null; // gravação incompleta: tratar como sem sessão
      parts.push(part);
    }
    return parts.join('');
  },

  async setItem(key: string, value: string): Promise<void> {
    const previous = await readCount(key);
    const parts = splitChunks(value, CHUNK);
    for (let i = 0; i < parts.length; i++) await SecureStore.setItemAsync(partKey(key, i), parts[i]!);
    await SecureStore.setItemAsync(countKey(key), String(parts.length));
    await removeParts(key, parts.length, previous);
  },

  async removeItem(key: string): Promise<void> {
    const n = await readCount(key);
    await removeParts(key, 0, n);
    await SecureStore.deleteItemAsync(countKey(key));
    await AsyncStorage.removeItem(key);
  },
};
