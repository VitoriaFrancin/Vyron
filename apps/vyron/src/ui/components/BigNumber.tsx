import { StyleSheet, View } from 'react-native';

import { Text } from './Text';

/** Número de destaque: parte inteira grande, fração/unidade menor e apagada. Ex.: "R$ 4.218" + ",90". */
export function BigNumber({ main, fraction, unit, size = 'display' }: {
  main: string;
  fraction?: string;
  unit?: string;
  size?: 'hero' | 'display' | 'title';
}) {
  return (
    <View style={styles.row} accessible accessibilityLabel={`${main}${fraction ?? ''}${unit ? ` ${unit}` : ''}`}>
      <Text variant={size}>{main}</Text>
      {fraction ? (
        <Text variant={size} tone="faint">
          {fraction}
        </Text>
      ) : null}
      {unit ? (
        <Text variant="label" tone="muted" style={styles.unit}>
          {unit}
        </Text>
      ) : null}
    </View>
  );
}

/** Separa "R$ 4.218,90" em { main: "R$ 4.218", fraction: ",90" }. */
export function splitMoney(formatted: string) {
  const i = formatted.lastIndexOf(',');
  return i < 0 ? { main: formatted } : { main: formatted.slice(0, i), fraction: formatted.slice(i) };
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'baseline' },
  unit: { marginLeft: 6 },
});
