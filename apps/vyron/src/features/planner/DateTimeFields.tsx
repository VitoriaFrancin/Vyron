import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { civilFromIso, civilToIso } from '@vyron/core';
import { CalendarDays, Clock, X } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/ui/components';
import { colors, radius, space } from '@/ui/tokens';

type Props = { label: string; value: string | null; onChange: (v: string | null) => void };

function formatDate(iso: string) {
  const d = civilFromIso(iso);
  return `${String(d.day).padStart(2, '0')}/${String(d.month).padStart(2, '0')}/${d.year}`;
}

/** Campo de data (AAAA-MM-DD) com o seletor nativo do Android. */
export function DateField({ label, value, onChange }: Props) {
  function open() {
    const d = value ? civilFromIso(value) : null;
    DateTimePickerAndroid.open({
      mode: 'date',
      value: d ? new Date(d.year, d.month - 1, d.day) : new Date(),
      onChange: (event, date) => {
        if (event.type === 'set' && date) {
          onChange(civilToIso({ year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() }));
        }
      },
    });
  }
  return <Field label={label} icon="date" text={value ? formatDate(value) : null} onOpen={open} onClear={() => onChange(null)} />;
}

/** Campo de hora (HH:MM) com o seletor nativo do Android, 24 h. */
export function TimeField({ label, value, onChange }: Props) {
  function open() {
    const [h, m] = (value ?? '09:00').split(':').map(Number);
    const base = new Date();
    base.setHours(h ?? 9, m ?? 0, 0, 0);
    DateTimePickerAndroid.open({
      mode: 'time',
      is24Hour: true,
      value: base,
      onChange: (event, date) => {
        if (event.type === 'set' && date) {
          onChange(`${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`);
        }
      },
    });
  }
  return <Field label={label} icon="time" text={value ? value.slice(0, 5) : null} onOpen={open} onClear={() => onChange(null)} />;
}

function Field({ label, icon, text, onOpen, onClear }: { label: string; icon: 'date' | 'time'; text: string | null; onOpen: () => void; onClear: () => void }) {
  const Icon = icon === 'date' ? CalendarDays : Clock;
  return (
    <View style={styles.wrap}>
      <Text variant="label" tone="muted">
        {label}
      </Text>
      <View style={styles.row}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${text ?? 'vazio'}`} onPress={onOpen} style={styles.field}>
          <Icon color={colors.petrolLight} size={18} />
          <Text tone={text ? 'default' : 'faint'}>{text ?? 'Definir'}</Text>
        </Pressable>
        {text ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Limpar ${label}`} onPress={onClear} hitSlop={8} style={styles.clear}>
            <X color={colors.textMuted} size={18} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export const fieldStyles = StyleSheet.create({
  field: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 52,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
  },
});
const styles = StyleSheet.create({
  wrap: { flex: 1, gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  field: fieldStyles.field,
  clear: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface2 },
});
