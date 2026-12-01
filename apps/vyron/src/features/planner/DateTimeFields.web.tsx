import { StyleSheet, View } from 'react-native';

import { Text } from '@/ui/components';
import { colors, fonts, radius, space } from '@/ui/tokens';

type Props = { label: string; value: string | null; onChange: (v: string | null) => void };

// Web: usa os seletores nativos do navegador (<input type="date|time">).
const inputStyle = {
  minHeight: 52,
  padding: `0 ${space.lg}px`,
  borderRadius: radius.md,
  background: colors.surface2,
  border: `1px solid ${colors.border}`,
  color: colors.text,
  fontFamily: fonts.regular,
  fontSize: 16,
  colorScheme: 'dark',
} as const;

function Field({ label, type, value, onChange }: Props & { type: 'date' | 'time' }) {
  return (
    <View style={styles.wrap}>
      <Text variant="label" tone="muted">
        {label}
      </Text>
      <input
        aria-label={label}
        type={type}
        value={value ? value.slice(0, type === 'time' ? 5 : 10) : ''}
        onChange={(e) => onChange(e.target.value === '' ? null : e.target.value)}
        style={inputStyle}
      />
    </View>
  );
}

export const DateField = (p: Props) => <Field {...p} type="date" />;
export const TimeField = (p: Props) => <Field {...p} type="time" />;

const styles = StyleSheet.create({ wrap: { flex: 1, gap: space.xs } });
