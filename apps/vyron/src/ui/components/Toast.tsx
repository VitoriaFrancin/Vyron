import { CircleAlert, CircleCheck, Info } from 'lucide-react-native';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptic } from '@/ui/haptics';
import { colors, radius, space } from '@/ui/tokens';

import { Text } from './Text';

type Tone = 'success' | 'error' | 'info';
type ToastData = { id: number; tone: Tone; message: string; action?: { label: string; onPress: () => void } };
type Api = {
  show: (message: string, opts?: { tone?: Tone; action?: ToastData['action'] }) => void;
  success: (message: string, action?: ToastData['action']) => void;
  error: (message: string) => void;
};

const Ctx = createContext<Api | null>(null);

/** Avisos curtos e não invasivos acima da barra de abas (sucesso, erro, desfazer). */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastData | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback<Api['show']>((message, opts) => {
    const tone = opts?.tone ?? 'info';
    if (tone === 'success') haptic.success();
    if (tone === 'error') haptic.error();
    if (timer.current) clearTimeout(timer.current);
    setToast({ id: Date.now(), tone, message, action: opts?.action });
    timer.current = setTimeout(() => setToast(null), opts?.action ? 5000 : 2600);
  }, []);
  const api = useMemo<Api>(
    () => ({ show, success: (m, action) => show(m, { tone: 'success', action }), error: (m) => show(m, { tone: 'error' }) }),
    [show],
  );
  return (
    <Ctx.Provider value={api}>
      {children}
      {toast ? <ToastView key={toast.id} toast={toast} onClose={() => setToast(null)} /> : null}
    </Ctx.Provider>
  );
}

export function useToast(): Api {
  const api = useContext(Ctx);
  if (!api) throw new Error('useToast fora do ToastProvider');
  return api;
}

function ToastView({ toast, onClose }: { toast: ToastData; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(anim, { toValue: 1, duration: 180, useNativeDriver: true }).start();
  }, [anim]);
  const Icon = toast.tone === 'success' ? CircleCheck : toast.tone === 'error' ? CircleAlert : Info;
  const color = toast.tone === 'success' ? colors.success : toast.tone === 'error' ? colors.danger : colors.accent;
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(insets.bottom, space.md) + 84 }]}>
      <Animated.View
        accessibilityLiveRegion="polite"
        accessibilityRole="alert"
        style={[styles.toast, { opacity: anim, transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }]}
      >
        <Icon color={color} size={18} />
        <Text variant="label" style={{ flex: 1 }}>
          {toast.message}
        </Text>
        {toast.action ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              toast.action!.onPress();
              onClose();
            }}
            hitSlop={10}
          >
            <Text variant="label" tone="accent">
              {toast.action.label}
            </Text>
          </Pressable>
        ) : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: space.lg, right: space.lg, alignItems: 'center' },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    width: '100%',
    maxWidth: 480,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
    boxShadow: '0px 10px 30px rgba(0,0,0,0.5)',
  },
});
