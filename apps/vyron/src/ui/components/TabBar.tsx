import type { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptic } from '@/ui/haptics';
import { useKeyboardOpen } from '@/ui/useKeyboard';
import { colors, radius, space } from '@/ui/tokens';

import { Orb } from './Orb';
import { Text } from './Text';

type BottomTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

/** Barra de abas fixa no rodapé. O Vyron (assistente) fica no centro, em destaque, ao alcance do polegar. */
export function TabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardOpen();
  if (keyboard) return null;
  return (
    <View style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, space.sm) }]}>
      <View style={styles.bar}>
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key]!;
          const focused = state.index === index;
          const color = focused ? colors.text : colors.textMuted;
          const label = typeof options.title === 'string' ? options.title : route.name;
          const center = route.name === 'vyron';
          const onPress = () => {
            haptic.tap();
            const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) navigateToTab(route.key);
          };
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={label}
              onPress={onPress}
              style={({ pressed }) => [styles.item, pressed && { opacity: 0.7 }]}
            >
              {center ? (
                <View style={[styles.orbWrap, focused && styles.orbActive]}>
                  <Orb size={40} still />
                </View>
              ) : (
                <View style={[styles.icon, focused && styles.iconActive]}>{options.tabBarIcon?.({ focused, color, size: 22 })}</View>
              )}
              <Text variant="caption" numberOfLines={1} style={[styles.label, { color }]}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(8,13,18,0.94)', borderTopWidth: 1, borderTopColor: colors.border },
  bar: { flexDirection: 'row', width: '100%', maxWidth: 560, alignSelf: 'center', paddingTop: 6, paddingHorizontal: space.xs },
  item: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 2, minHeight: 56 },
  icon: { width: 48, height: 32, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  iconActive: { backgroundColor: colors.surface2 },
  orbWrap: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', marginTop: -14, borderWidth: 2, borderColor: colors.bg },
  orbActive: { borderColor: colors.petrol },
  label: { fontSize: 11, lineHeight: 14 },
});
