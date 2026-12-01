import { Tabs } from 'expo-router';
import { CalendarDays, HeartPulse, House, Sparkles, Wallet } from 'lucide-react-native';
import { useWindowDimensions } from 'react-native';

import { colors } from '@/ui/tokens';

export default function TabsLayout() {
  const { width } = useWindowDimensions();
  const wide = width >= 1024; // desktop/tablet: navegação lateral

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarPosition: wide ? 'left' : 'bottom',
        tabBarVariant: wide ? 'material' : 'uikit',
        tabBarLabelPosition: wide ? 'beside-icon' : 'below-icon',
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.surface1, borderColor: colors.border, ...(wide ? { width: 232 } : null) },
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Início', tabBarIcon: ({ color, size }) => <House color={color} size={size} /> }} />
      <Tabs.Screen name="dia" options={{ title: 'Dia', tabBarIcon: ({ color, size }) => <CalendarDays color={color} size={size} /> }} />
      <Tabs.Screen name="vyron" options={{ title: 'Vyron', tabBarIcon: ({ color, size }) => <Sparkles color={color} size={size} /> }} />
      <Tabs.Screen name="saude" options={{ title: 'Saúde', tabBarIcon: ({ color, size }) => <HeartPulse color={color} size={size} /> }} />
      <Tabs.Screen name="financas" options={{ title: 'Finanças', tabBarIcon: ({ color, size }) => <Wallet color={color} size={size} /> }} />
    </Tabs>
  );
}
