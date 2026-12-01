import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LoginForm } from '@/features/auth/LoginForm';
import { Orb, Text } from '@/ui/components';
import { colors, radius, space } from '@/ui/tokens';

export default function LoginScreen() {
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.brand}>
        <Orb size={88} />
        <Text variant="title" tone="accent" style={styles.wordmark}>
          VYRON
        </Text>
      </View>
      <View style={styles.card}>
        <LoginForm />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg, justifyContent: 'center', padding: space.lg, gap: space.xxl },
  brand: { alignItems: 'center', gap: space.lg },
  wordmark: { letterSpacing: 10 },
  card: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    backgroundColor: colors.surface1,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: space.xl,
    gap: space.lg,
  },
});
