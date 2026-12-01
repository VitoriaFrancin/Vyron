import { REMINDER_OPTIONS } from '@vyron/core';
import { StyleSheet, View } from 'react-native';

import { Chip, Text } from '@/ui/components';
import { space } from '@/ui/tokens';

export function ReminderPicker({ value, onChange, hint }: { value: number | null; onChange: (v: number | null) => void; hint?: string | null }) {
  return (
    <View style={{ gap: space.sm }}>
      <Text variant="label" tone="muted">
        Lembrete
      </Text>
      <View style={styles.chips}>
        <Chip label="Nenhum" selected={value === null} onPress={() => onChange(null)} />
        {REMINDER_OPTIONS.map((o) => (
          <Chip key={o.minutes} label={o.label} selected={value === o.minutes} onPress={() => onChange(o.minutes)} />
        ))}
      </View>
      {hint ? (
        <Text variant="caption" tone="muted">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm } });
