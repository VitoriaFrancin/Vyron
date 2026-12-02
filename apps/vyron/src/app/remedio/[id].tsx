import { civilToIso, formatUnits, medicationInputSchema, stockDaysLeft, today as todayIn } from '@vyron/core';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Check, PackagePlus, Plus, Trash2, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Switch, View } from 'react-native';

import { WeekdayPicker } from '@/features/habits/WeekdayPicker';
import { useAddStock, useDeleteMedication, useHealthConsent, useMedication, useSaveMedication } from '@/features/health/api';
import { DateField, TimeField } from '@/features/planner/DateTimeFields';
import { useProfile } from '@/features/profile/useProfile';
import { confirmAction } from '@/lib/confirm';
import { Button, Card, Chip, Screen, Text, TextField } from '@/ui/components';
import { colors, space } from '@/ui/tokens';

const num = (s: string) => Number(s.replace(',', '.'));

export default function RemedioScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'novo';
  const tz = useProfile().data?.timezone ?? 'America/Sao_Paulo';
  const consent = useHealthConsent();
  const med = useMedication(isNew ? null : id);
  const save = useSaveMedication();
  const del = useDeleteMedication();
  const addStock = useAddStock();

  const [name, setName] = useState('');
  const [dose, setDose] = useState('');
  const [units, setUnits] = useState('1');
  const [times, setTimes] = useState<string[]>(['08:00']);
  const [everyDay, setEveryDay] = useState(true);
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [start, setStart] = useState<string | null>(civilToIso(todayIn(tz)));
  const [end, setEnd] = useState<string | null>(null);
  const [trackStock, setTrackStock] = useState(false);
  const [stock, setStock] = useState('');
  const [refillDays, setRefillDays] = useState(5);
  const [bought, setBought] = useState('');
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    const m = med.data;
    if (!m) return;
    setName(m.name);
    setDose(m.dose);
    setUnits(formatUnits(m.units_per_dose));
    setTimes(m.times);
    setEveryDay(!m.weekdays);
    if (m.weekdays) setDays(m.weekdays);
    setStart(m.start_date);
    setEnd(m.end_date);
    setTrackStock(m.stock_units !== null);
    setStock(m.stock_units === null ? '' : formatUnits(m.stock_units));
    setRefillDays(m.refill_days);
  }, [med.data]);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/saude'));
  if (!isNew && med.isPending) {
    return (
      <Screen title="Remédio">
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }
  if (consent.data === false) {
    return (
      <Screen title="Remédio">
        <Text>Para cadastrar remédios, aceite o uso de dados de saúde na aba Saúde.</Text>
        <Button label="Ir para Saúde" onPress={() => router.replace('/saude')} />
      </Screen>
    );
  }

  const parsed = medicationInputSchema.safeParse({
    name,
    dose,
    units_per_dose: num(units),
    times,
    weekdays: everyDay ? null : days,
    start_date: start ?? '',
    end_date: end,
    stock_units: trackStock ? num(stock || 'x') : null,
    refill_days: refillDays,
  });
  const issue = parsed.success ? null : parsed.error.issues[0]?.message;
  const preview = parsed.success && parsed.data.stock_units !== null ? stockDaysLeft({ ...parsed.data }) : null;

  function onSave() {
    if (!parsed.success) return;
    setNote(null);
    save.mutate(
      { id: isNew ? null : id, input: parsed.data },
      { onSuccess: (saved) => (isNew ? router.replace(`/remedio/${saved.id}`) : setNote('Salvo. Os próximos avisos já seguem os novos horários.')) },
    );
  }

  return (
    <Screen title={isNew ? 'Novo remédio' : 'Remédio'}>
      <Card>
        <TextField label="Nome" value={name} onChangeText={setName} maxLength={80} placeholder="Ex.: Vitamina D" />
        <TextField label="Dose" value={dose} onChangeText={setDose} maxLength={80} placeholder="Ex.: 1 cápsula de 2.000 UI" />
      </Card>

      <Card title="Horários">
        {times.map((t, i) => (
          <View key={`${t}-${i}`} style={styles.timeRow}>
            <View style={{ flex: 1 }}>
              <TimeField label={`Horário ${i + 1}`} value={t} onChange={(v) => v && setTimes((ts) => ts.map((x, j) => (j === i ? v : x)))} />
            </View>
            {times.length > 1 ? (
              <Pressable accessibilityRole="button" accessibilityLabel={`Remover horário ${t}`} onPress={() => setTimes((ts) => ts.filter((_, j) => j !== i))} hitSlop={10}>
                <X color={colors.textMuted} size={18} />
              </Pressable>
            ) : null}
          </View>
        ))}
        {times.length < 12 ? (
          <Button label="Adicionar horário" variant="secondary" compact icon={Plus} onPress={() => setTimes((ts) => [...ts, '20:00'])} />
        ) : null}
        <View style={styles.between}>
          <Text>Todos os dias</Text>
          <Switch value={everyDay} onValueChange={setEveryDay} trackColor={{ true: colors.primary }} />
        </View>
        {!everyDay ? <WeekdayPicker value={days} onChange={setDays} /> : null}
        <DateField label="Começa em" value={start} onChange={setStart} />
        <DateField label="Termina em (opcional)" value={end} onChange={setEnd} />
      </Card>

      <Card title="Estoque">
        <View style={styles.between}>
          <Text style={{ flex: 1 }}>Controlar estoque e avisar para repor</Text>
          <Switch value={trackStock} onValueChange={setTrackStock} trackColor={{ true: colors.primary }} />
        </View>
        {trackStock ? (
          <>
            <View style={styles.timeRow}>
              <View style={{ flex: 1 }}>
                <TextField label="Tenho agora (unidades)" value={stock} onChangeText={setStock} keyboardType="decimal-pad" placeholder="30" />
              </View>
              <View style={{ flex: 1 }}>
                <TextField label="Sai por dose" value={units} onChangeText={setUnits} keyboardType="decimal-pad" placeholder="1" />
              </View>
            </View>
            <Text variant="label" tone="muted">
              Avisar quando durar só
            </Text>
            <View style={styles.chips}>
              {[3, 5, 7, 10, 15].map((d) => (
                <Chip key={d} label={`${d} dias`} selected={refillDays === d} onPress={() => setRefillDays(d)} />
              ))}
            </View>
            {preview !== null ? (
              <Text variant="caption" tone="faint">
                Dá para ~{preview} dia{preview === 1 ? '' : 's'}. O estoque baixa sozinho quando você marca "Tomei". Aviso às 9h.
              </Text>
            ) : null}
          </>
        ) : null}
      </Card>

      {!isNew && med.data?.stock_units !== null && med.data ? (
        <Card title="Comprei mais">
          <View style={styles.timeRow}>
            <View style={{ flex: 1 }}>
              <TextField label="Unidades compradas" value={bought} onChangeText={setBought} keyboardType="decimal-pad" placeholder="30" />
            </View>
            <Button
              label="Somar"
              compact
              icon={PackagePlus}
              disabled={!(num(bought) > 0)}
              loading={addStock.isPending}
              onPress={() =>
                addStock.mutate(
                  { med: med.data!, units: num(bought) },
                  {
                    onSuccess: () => {
                      setBought('');
                      setNote('Estoque atualizado.');
                    },
                  },
                )
              }
            />
          </View>
        </Card>
      ) : null}

      {!parsed.success && name && issue ? (
        <Text variant="caption" tone="muted">
          {issue}
        </Text>
      ) : null}
      {save.isError || del.isError || addStock.isError ? <Text tone="danger">Não foi possível salvar.</Text> : null}
      {note ? <Text tone="success">{note}</Text> : null}
      <Button label="Salvar" icon={Check} disabled={!parsed.success} loading={save.isPending} onPress={onSave} />
      {!isNew ? (
        <Button
          label="Excluir remédio"
          variant="danger"
          icon={Trash2}
          onPress={() =>
            confirmAction('Excluir remédio', `Apaga "${name}" e todo o histórico de doses. Não dá para desfazer.`, 'Excluir', () => del.mutate(id, { onSuccess: back }))
          }
        />
      ) : null}
      <Button label="Voltar" variant="secondary" icon={ArrowLeft} onPress={back} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  timeRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
