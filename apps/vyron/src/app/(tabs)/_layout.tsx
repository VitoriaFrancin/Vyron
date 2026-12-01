import { Tabs } from 'expo-router';
import { CalendarDays, HeartPulse, House, Sparkles, Wallet } from 'lucide-react-native';
import { useWindowDimensions } from 'react-native';

import { TabBar } from '@/ui/components';
import { colors, fonts } from '@/ui/tokens';

export default function TabsLayout() {
  const { width } = useWindowDimensions();
  const wide = width >= 1024; // desktop/tablet: navegação lateral; celular: barra flutuante

  return (
    <Tabs
      {...(wide ? {} : { tabBar: (props) => <TabBar {...props} /> })}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.bg },
        ...(wide
          ? {
              tabBarPosition: 'left' as const,
              tabBarVariant: 'material' as const,
              tabBarLabelPosition: 'beside-icon' as const,
              tabBarActiveTintColor: colors.text,
              tabBarInactiveTintColor: colors.textMuted,
              tabBarActiveBackgroundColor: colors.petrolDeep,
              tabBarLabelStyle: { fontFamily: fonts.medium },
              tabBarStyle: { backgroundColor: colors.surface1, borderColor: colors.border, width: 232 },
            }
          : {}),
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
