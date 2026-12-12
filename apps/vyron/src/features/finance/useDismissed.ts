import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

/**
 * Lista de ids dispensados pela usuária ("foi pontual", "ignorar"), guardada no aparelho.
 * É só preferência de exibição: não muda nenhum dado financeiro.
 */
export function useDismissed(storageKey: string) {
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => {
    AsyncStorage.getItem(storageKey)
      .then((v) => setIds(v ? (JSON.parse(v) as string[]) : []))
      .catch(() => setIds([]));
  }, [storageKey]);
  const dismiss = useCallback(
    (id: string) =>
      setIds((prev) => {
        const next = [...new Set([...prev, id])].slice(-200);
        void AsyncStorage.setItem(storageKey, JSON.stringify(next)).catch(() => {});
        return next;
      }),
    [storageKey],
  );
  return { ids, dismiss };
}
