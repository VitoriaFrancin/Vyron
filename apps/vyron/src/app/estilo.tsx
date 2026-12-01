import { formatBRL } from '@vyron/core';
import { Check, Mic, Pill, Sparkles } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  BarSpark,
  BigNumber,
  Button,
  Card,
  Chip,
  Dial,
  Orb,
  Screen,
  splitMoney,
  Text,
  WeekStrip,
  type WeekDay,
} from '@/ui/components';
import { colors, radius, space } from '@/ui/tokens';

// PRÉVIA DE ESTILO — todos os valores abaixo são ILUSTRATIVOS, só para avaliar o visual.
// Esta tela não lê nem grava dados e será removida quando o estilo for aplicado ao app.

const week: WeekDay[] = [
  { key: 'seg', weekday: 'S', day: 30, done: true },
  { key: 'ter', weekday: 'T', day: 1, done: true },
  { key: 'qua', weekday: 'Q', day: 2 },
  { key: 'qui', weekday: 'Q', day: 3 },
  { key: 'sex', weekday: 'S', day: 4 },
  { key: 'sab', weekday: 'S', day: 5 },
  { key: 'dom', weekday: 'D', day: 6 },
];

const meds = [
  { name: 'Vitamina D', dose: '1 cápsula · 09:00', taken: true },
  { name: 'Magnésio', dose: '100 mg · 21:30', taken: false },
];

export default function EstiloScreen() {
  const [day, setDay] = useState('ter');
  const [applied, setApplied] = useState<'pending' | 'applied' | 'undone'>('pending');
  const money = splitMoney(formatBRL(421890));

  return (
    <Screen>
      <View style={styles.notice}>
        <Text variant="caption" tone="accent">
          Prévia de estilo · dados ilustrativos
        </Text>
      </View>

      <View>
        <Text variant="label" tone="muted">
          terça-feira, 1 de dezembro
        </Text>
        <Text variant="display">Boa noite, Vitória</Text>
      </View>

      <View style={styles.dialWrap}>
        <Dial progress={0.62}>
          <Text variant="display">3/5</Text>
          <Text variant="caption" tone="muted">
            hábitos de hoje
          </Text>
        </Dial>
      </View>

      <WeekStrip days={week} selected={day} onSelect={setDay} />

      <Card title="Saldo do mês" right={<Chip label="+6% vs nov" tone="success" />}>
        <BigNumber main={money.main} fraction={money.fraction} />
        <View style={styles.row}>
          <Chip label="Alimentação" selected />
          <Chip label="Transporte" />
          <Chip label="Lazer" />
        </View>
      </Card>

      <View style={styles.vyron}>
        <Orb size={96} />
        <Text variant="caption" tone="accent">
          VYRON
        </Text>
        <Text variant="title" style={styles.center}>
          Amanhã você tem 3 compromissos. A academia cabe às 7h, e o resto do dia{' '}
          <Text variant="serif" tone="accent">
            fica livre.
          </Text>
        </Text>
      </View>

      <Card highlight title="Ajustes propostos" right={applied === 'applied' ? <Chip label="Aplicado" tone="success" /> : null}>
        <View style={styles.proposal}>
          <View style={styles.check}>
            <Check color={colors.accent} size={14} />
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="caption" tone="muted">
              Quarta, antes da reunião das 9h
            </Text>
            <Text variant="label">
              <Text variant="label" tone="faint" style={styles.strike}>
                Corrida 18h
              </Text>
              {'  →  '}Corrida 7h
            </Text>
          </View>
        </View>
        <View style={styles.row}>
          <Button
            compact
            variant="ghost"
            label={applied === 'applied' ? 'Desfazer' : 'Agora não'}
            onPress={() => setApplied(applied === 'applied' ? 'undone' : 'undone')}
          />
          <View style={{ flex: 1 }}>
            <Button compact label="Aplicar à semana" icon={Sparkles} onPress={() => setApplied('applied')} disabled={applied === 'applied'} />
          </View>
        </View>
      </Card>

      <Card title="Adesão semanal" right={<Chip label="Ótima" selected />}>
        <View style={styles.between}>
          <BigNumber main="92" unit="%" />
          <BarSpark values={[0.3, 0.8, 0.5, 1, 0.9, 0.2, 0.95, 0.85, 0.6, 1]} />
        </View>
      </Card>

      {meds.map((m) => (
        <View key={m.name} style={styles.med}>
          <View style={styles.medIcon}>
            <Pill color={colors.petrolLight} size={20} />
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="label">{m.name}</Text>
            <Text variant="caption" tone="muted">
              {m.dose}
            </Text>
          </View>
          <View style={[styles.radio, m.taken && styles.radioOn]}>{m.taken ? <Check color={colors.bg} size={14} /> : null}</View>
        </View>
      ))}

      <View style={styles.ask}>
        <Text tone="faint" style={{ flex: 1 }}>
          Pergunte ao Vyron…
        </Text>
        <View style={styles.mic}>
          <Mic color={colors.text} size={18} />
        </View>
      </View>

      <Button label="Botão principal" onPress={() => {}} />
      <Button label="Botão secundário" variant="secondary" onPress={() => {}} />
      <View style={{ height: 24 }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  notice: { alignSelf: 'flex-start', borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderStrong, paddingHorizontal: 12, paddingVertical: 4 },
  dialWrap: { alignItems: 'center' },
  row: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap', alignItems: 'center' },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  vyron: { alignItems: 'center', gap: space.md, paddingVertical: space.lg },
  center: { textAlign: 'center' },
  proposal: { flexDirection: 'row', gap: space.md, alignItems: 'center' },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 1, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  strike: { textDecorationLine: 'line-through' },
  med: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.surface1,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.md,
  },
  medIcon: { width: 48, height: 48, borderRadius: radius.md, backgroundColor: colors.petrolDeep, alignItems: 'center', justifyContent: 'center' },
  radio: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderColor: colors.textFaint, alignItems: 'center', justifyContent: 'center' },
  radioOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  ask: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.surface2,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingLeft: space.lg,
    padding: 6,
  },
  mic: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.petrol, alignItems: 'center', justifyContent: 'center' },
});
