import {
  addDays,
  buildRRule,
  civilFromIso,
  civilToIso,
  describeRRule,
  eventInputSchema,
  fromLocal,
  presetFromRRule,
  REPEAT_LABELS,
  type RepeatPreset,
  today as todayIn,
  toLocal,
} from '@vyron/core';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Trash2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, StyleSheet, View } from 'react-native';

import { DateField, TimeField } from '@/features/planner/DateTimeFields';
import { useCancelOccurrence, useDeleteEvent, useEvent, useSaveEvent } from '@/features/planner/events';
import { ReminderPicker } from '@/features/planner/ReminderPicker';
import { syncReminder, useInvalidateReminder, useReminderOffset } from '@/features/planner/reminders';
import { useProfile } from '@/features/profile/useProfile';
import { Button, Card, Chip, Screen, Text, TextField } from '@/ui/components';
import { colors, space } from '@/ui/tokens';

type Choice = { text: string; style?: 'destructive' | 'cancel'; onPress?: () => void };
function ask(message: string, choices: Choice[]) {
  if (Platform.OS === 'web') {
    // Web: sequência de confirmações simples, na ordem das opções destrutivas.
    for (const c of choices.filter((c) => c.style !== 'cancel')) {
      if (window.confirm(`${message}\n\n${c.text}?`)) return c.onPress?.();
    }
    return;
  }
  Alert.alert('Apagar evento', message, choices);
}

const hhmm = (h: number, m: number) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;

export default function EventoScreen() {
  const params = useLocalSearchParams<{ id: string; date?: string; occ?: string }>();
  const isNew = params.id === 'novo';
  const tz = useProfile().data?.timezone ?? 'America/Sao_Paulo';
  const event = useEvent(isNew ? null : params.id);
  const save = useSaveEvent();
  const remove = useDeleteEvent();
  const cancelOcc = useCancelOccurrence();

  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [allDay, setAllDay] = useState(false);
  const [date, setDate] = useState<string | null>(params.date ?? civilToIso(todayIn(tz)));
  const [start, setStart] = useState<string | null>('09:00');
  const [end, setEnd] = useState<string | null>('10:00');
  const [repeat, setRepeat] = useState<RepeatPreset>('none');
  const [until, setUntil] = useState<string | null>(null);
  const [customRule, setCustomRule] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [reminder, setReminder] = useState<number | null>(null);
  const [reminderNote, setReminderNote] = useState<string | null>(null);
  const reminderQuery = useReminderOffset(isNew ? null : { kind: 'event', id: params.id });
  const invalidateReminder = useInvalidateReminder();
  useEffect(() => {
    if (reminderQuery.data !== undefined) setReminder(reminderQuery.data);
  }, [reminderQuery.data]);

  useEffect(() => {
    const e = event.data;
    if (!e) return;
    const s = toLocal(new Date(e.starts_at), e.timezone);
    const f = toLocal(new Date(e.ends_at), e.timezone);
    setTitle(e.title);
    setLocation(e.location ?? '');
    setNotes(e.notes ?? '');
    setAllDay(e.all_day);
    setDate(civilToIso(s));
    setStart(hhmm(s.hour, s.minute));
    setEnd(hhmm(f.hour, f.minute));
    const p = presetFromRRule(e.rrule);
    if (p) {
      setRepeat(p.preset);
      setUntil(p.until);
      setCustomRule(null);
    } else setCustomRule(e.rrule);
  }, [event.data]);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/dia'));
  const readOnly = Boolean(event.data?.feed_id);

  function buildInput() {
    if (!date) return null;
    const day = civilFromIso(date);
    const [sh, sm] = (start ?? '00:00').split(':').map(Number);
    const [eh, em] = (end ?? '00:00').split(':').map(Number);
    const startsAt = allDay ? fromLocal({ ...day, hour: 0, minute: 0, second: 0 }, tz) : fromLocal({ ...day, hour: sh!, minute: sm!, second: 0 }, tz);
    const endsAt = allDay
      ? fromLocal({ ...addDays(day, 1), hour: 0, minute: 0, second: 0 }, tz)
      : fromLocal({ ...day, hour: eh!, minute: em!, second: 0 }, tz);
    return {
      title,
      location: location.trim() || null,
      notes: notes.trim() || null,
      starts_at: startsAt.toISOString(),
      ends_at: endsAt.toISOString(),
      all_day: allDay,
      timezone: event.data?.timezone ?? tz,
      rrule: customRule ?? buildRRule(repeat, until),
    };
  }
  const input = buildInput();
  const validation = input ? eventInputSchema.safeParse(input) : null;
  const error = validation && !validation.success ? validation.error.issues[0]?.message : !input ? 'Escolha a data' : null;

  if (!isNew && event.isPending) {
    return (
      <Screen title="Evento">
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }
  if (!isNew && (event.isError || !event.data)) {
    return (
      <Screen title="Evento">
        <Text tone="danger">Evento não encontrado.</Text>
        <Button label="Voltar" variant="secondary" icon={ArrowLeft} onPress={back} />
      </Screen>
    );
  }

  function onDelete() {
    if (!event.data) return;
    const id = event.data.id;
    const choices: Choice[] = [{ text: 'Cancelar', style: 'cancel' }];
    if (event.data.rrule && params.occ) {
      choices.push({
        text: 'Só esta ocorrência',
        style: 'destructive',
        onPress: () => cancelOcc.mutate({ eventId: id, originalStart: new Date(params.occ!) }, { onSuccess: back }),
      });
    }
    choices.push({ text: event.data.rrule ? 'Todas as ocorrências' : 'Apagar', style: 'destructive', onPress: () => remove.mutate(id, { onSuccess: back }) });
    ask(`Apagar "${event.data.title}"?`, choices);
  }

  return (
    <Screen title={isNew ? 'Novo evento' : readOnly ? 'Evento do Google' : 'Evento'}>
      {readOnly ? (
        <Card highlight>
          <Text tone="muted">Importado do Google Calendar. Para alterar, edite no Google; o Vyron atualiza na próxima sincronização.</Text>
        </Card>
      ) : null}
      <Card>
        <TextField label="Título" value={title} onChangeText={(v) => (setTitle(v), setSaved(false))} maxLength={200} editable={!readOnly} />
        <View style={styles.chips}>
          <Chip label="Com horário" selected={!allDay} onPress={readOnly ? undefined : () => (setAllDay(false), setSaved(false))} />
          <Chip label="Dia inteiro" selected={allDay} onPress={readOnly ? undefined : () => (setAllDay(true), setSaved(false))} />
        </View>
        <DateField label="Data" value={date} onChange={(v) => !readOnly && (setDate(v), setSaved(false))} />
        {!allDay ? (
          <View style={styles.row}>
            <TimeField label="Início" value={start} onChange={(v) => !readOnly && (setStart(v), setSaved(false))} />
            <TimeField label="Fim" value={end} onChange={(v) => !readOnly && (setEnd(v), setSaved(false))} />
          </View>
        ) : null}
        <TextField label="Local" value={location} onChangeText={(v) => (setLocation(v), setSaved(false))} maxLength={300} editable={!readOnly} />
        <TextField
          label="Notas"
          value={notes}
          onChangeText={(v) => (setNotes(v), setSaved(false))}
          multiline
          maxLength={5000}
          editable={!readOnly}
          style={{ minHeight: 80, textAlignVertical: 'top' }}
        />
      </Card>

      <Card title="Repetição">
        {customRule ? (
          <Text tone="muted">{(() => { try { return describeRRule(customRule); } catch { return 'Repetição personalizada'; } })()}</Text>
        ) : (
          <>
            <View style={styles.chips}>
              {(Object.keys(REPEAT_LABELS) as RepeatPreset[]).map((k) => (
                <Chip key={k} label={REPEAT_LABELS[k]} selected={repeat === k} onPress={readOnly ? undefined : () => (setRepeat(k), setSaved(false))} />
              ))}
            </View>
            {repeat !== 'none' ? <DateField label="Termina em (opcional)" value={until} onChange={(v) => (setUntil(v), setSaved(false))} /> : null}
          </>
        )}
      </Card>

      <Card>
        <ReminderPicker value={reminder} onChange={(v) => (setReminder(v), setSaved(false))} />
        {readOnly ? (
          <Button
            compact
            variant="secondary"
            label="Salvar lembrete"
            onPress={async () => {
              if (!event.data) return;
              try {
                const ok = await syncReminder({ kind: 'event', id: event.data.id }, reminder, event.data);
                setReminderNote(ok ? 'Lembrete salvo.' : 'Sem próxima ocorrência para lembrar.');
              } catch {
                setReminderNote('Não foi possível salvar o lembrete.');
              }
              invalidateReminder({ kind: 'event', id: event.data.id });
            }}
          />
        ) : null}
        {reminderNote ? <Text tone="muted">{reminderNote}</Text> : null}
      </Card>

      {!readOnly ? (
        <>
          {error ? <Text tone="danger">{error}</Text> : null}
          {save.isError ? <Text tone="danger">Não foi possível salvar. Verifique a conexão.</Text> : null}
          {saved ? <Text tone="success">Salvo.</Text> : null}
          <Button
            label={isNew ? 'Criar evento' : 'Salvar'}
            disabled={!validation?.success}
            loading={save.isPending}
            onPress={() =>
              input &&
              save.mutate(
                { id: isNew ? null : params.id, input },
                {
                  onSuccess: async (savedId) => {
                    try {
                      const ok = await syncReminder({ kind: 'event', id: savedId }, reminder, input);
                      setReminderNote(ok ? null : 'Lembrete não agendado: não há próxima ocorrência.');
                    } catch {
                      setReminderNote('Evento salvo, mas não foi possível agendar o lembrete.');
                    }
                    invalidateReminder({ kind: 'event', id: savedId });
                    if (isNew) back();
                    else setSaved(true);
                  },
                },
              )
            }
          />
        </>
      ) : null}
      <Button label="Voltar" variant="secondary" icon={ArrowLeft} onPress={back} />
      {!isNew && !readOnly ? <Button label="Apagar evento" variant="danger" icon={Trash2} onPress={onDelete} loading={remove.isPending || cancelOcc.isPending} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
