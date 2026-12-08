import { bestOf, formatDuration, formatKg, formatPace, pace, personalRecords, type PR } from '@vyron/core';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Check, Flag, Plus, RotateCcw, Trash2, Trophy, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { TextInput } from '@/ui/components/TextInput';

import { type Exercise, type SetRow, useDeleteSession, useDeleteSet, useExercises, useFinishSession, useSaveSet, useSession, useSetHistory } from '@/features/fitness/api';
import { ExercisePicker } from '@/features/fitness/ExercisePicker';
import { confirmAction } from '@/lib/confirm';
import { Button, Card, Screen, Text } from '@/ui/components';
import { colors, fonts, fontSize, radius, space } from '@/ui/tokens';

const PR_LABEL: Record<PR, string> = { weight: 'maior carga', e1rm: 'melhor série', distance: 'maior distância', pace: 'melhor ritmo' };
const toNum = (t: string) => {
  const v = Number(t.replace(',', '.'));
  return t.trim() && Number.isFinite(v) && v >= 0 ? v : null;
};
const show = (v: number | null) => (v === null ? '' : String(v).replace('.', ','));

export default function TreinoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useSession(id);
  const exercises = useExercises();
  const history = useSetHistory();
  const saveSet = useSaveSet();
  const delSet = useDeleteSet();
  const finish = useFinishSession();
  const delSession = useDeleteSession();
  const [edits, setEdits] = useState<Record<string, Partial<SetRow>>>({});
  const [picking, setPicking] = useState(false);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/treinos'));
  const sets = useMemo(() => (q.data?.sets ?? []).map((s) => ({ ...s, ...edits[`${s.slot}-${s.set_no}`] })), [q.data, edits]);

  if (q.isPending || exercises.isPending || history.isPending) {
    return (
      <Screen title="Treino">
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }
  if (q.isError || !q.data) {
    return (
      <Screen title="Treino">
        <Text tone="danger">Treino não encontrado.</Text>
        <Button label="Voltar" variant="secondary" icon={ArrowLeft} onPress={back} />
      </Screen>
    );
  }

  const { session } = q.data;
  const finished = Boolean(session.finished_at);
  const past = (history.data ?? []).filter((h) => h.session_id !== id);
  const exOf = (eid: string): Exercise | undefined => exercises.data?.find((e) => e.id === eid);
  const slots = [...new Set(sets.map((s) => s.slot))].sort((a, b) => a - b);

  const prsOf = (s: SetRow): PR[] => {
    if (!s.done) return [];
    const prev = past.filter((h) => h.exercise_id === s.exercise_id);
    // compara também com as séries anteriores deste treino, para não marcar recorde duas vezes
    const earlier = sets.filter((o) => o.exercise_id === s.exercise_id && o.done && (o.slot < s.slot || (o.slot === s.slot && o.set_no < s.set_no)));
    const best = bestOf([...prev, ...earlier.map((o) => ({ ...o, date: session.local_date }))]);
    return personalRecords({ ...s, date: session.local_date }, best, prev.length > 0);
  };

  const commit = (s: SetRow, patch: Partial<SetRow>) => {
    const next = { ...s, ...patch };
    setEdits((e) => ({ ...e, [`${s.slot}-${s.set_no}`]: { ...e[`${s.slot}-${s.set_no}`], ...patch } }));
    saveSet.mutate(next, {
      onSuccess: () =>
        setEdits((e) => {
          const { [`${s.slot}-${s.set_no}`]: _drop, ...rest } = e;
          return rest;
        }),
    });
  };
  const edit = (s: SetRow, patch: Partial<SetRow>) => setEdits((e) => ({ ...e, [`${s.slot}-${s.set_no}`]: { ...e[`${s.slot}-${s.set_no}`], ...patch } }));

  const done = sets.filter((s) => s.done);
  const volume = done.reduce((v, s) => v + (s.weight_kg ?? 0) * (s.reps ?? 0), 0);
  const prCount = done.filter((s) => prsOf(s).length).length;
  const minutes = finished ? Math.round((new Date(session.finished_at!).getTime() - new Date(session.started_at).getTime()) / 60000) : null;

  function addSet(slot: number) {
    const mine = sets.filter((s) => s.slot === slot);
    const last = mine.at(-1)!;
    saveSet.mutate({ ...last, id: undefined, set_no: last.set_no + 1, done: false });
  }
  function addExercise(e: Exercise) {
    const slot = slots.length ? Math.max(...slots) + 1 : 0;
    saveSet.mutate({
      session_id: id,
      exercise_id: e.id,
      slot,
      set_no: 1,
      reps: e.kind === 'cardio' ? null : 10,
      weight_kg: null,
      duration_s: e.kind === 'cardio' ? 1800 : null,
      distance_m: null,
      done: false,
    });
    setPicking(false);
  }

  return (
    <Screen title={session.name} subtitle={finished ? `Concluído · ${session.local_date.slice(8, 10)}/${session.local_date.slice(5, 7)}` : 'Em andamento'}>
      {finished ? (
        <Card highlight>
          <View style={styles.stats}>
            <Stat value={`${done.length}`} label="séries" />
            <Stat value={volume ? `${Math.round(volume).toLocaleString('pt-BR')}` : '—'} label="kg de volume" />
            <Stat value={minutes !== null ? `${minutes}` : '—'} label="minutos" />
            <Stat value={`${prCount}`} label="recordes" />
          </View>
        </Card>
      ) : null}

      {slots.map((slot) => {
        const mine = sets.filter((s) => s.slot === slot);
        const ex = exOf(mine[0]!.exercise_id);
        const cardio = ex?.kind === 'cardio';
        return (
          <Card key={slot} title={ex?.name ?? 'Exercício'}>
            {mine.map((s) => {
              const prs = prsOf(s);
              const p = cardio ? pace(s) : null;
              return (
                <View key={s.set_no}>
                  <View style={styles.setRow}>
                    <Text variant="label" tone="faint" style={{ width: 22 }}>
                      {s.set_no}
                    </Text>
                    {cardio ? (
                      <>
                        <Field label="min" value={s.duration_s === null ? '' : show(Math.round(s.duration_s / 60))} onChange={(t) => edit(s, { duration_s: toNum(t) === null ? null : Math.round(toNum(t)! * 60) })} onBlur={() => s.done && commit(s, {})} />
                        <Field label="km" value={s.distance_m === null ? '' : show(s.distance_m / 1000)} onChange={(t) => edit(s, { distance_m: toNum(t) === null ? null : Math.round(toNum(t)! * 1000) })} onBlur={() => s.done && commit(s, {})} />
                      </>
                    ) : (
                      <>
                        <Field label="kg" value={show(s.weight_kg)} onChange={(t) => edit(s, { weight_kg: toNum(t) })} onBlur={() => s.done && commit(s, {})} />
                        <Text tone="faint">×</Text>
                        <Field label="reps" value={show(s.reps)} onChange={(t) => edit(s, { reps: toNum(t) === null ? null : Math.round(toNum(t)!) })} onBlur={() => s.done && commit(s, {})} />
                      </>
                    )}
                    <View style={{ flex: 1 }} />
                    {!s.done ? (
                      <Pressable accessibilityRole="button" accessibilityLabel={`Remover série ${s.set_no}`} onPress={() => delSet.mutate(s)} hitSlop={8}>
                        <X color={colors.textFaint} size={16} />
                      </Pressable>
                    ) : null}
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: s.done }}
                      accessibilityLabel={`Série ${s.set_no} feita`}
                      onPress={() => commit(s, { done: !s.done })}
                      style={[styles.check, s.done && styles.checkOn]}
                    >
                      <Check color={s.done ? colors.bg : colors.textFaint} size={18} />
                    </Pressable>
                  </View>
                  {p || prs.length ? (
                    <View style={styles.meta}>
                      {p ? (
                        <Text variant="caption" tone="faint">
                          {formatPace(p)}
                        </Text>
                      ) : null}
                      {prs.length ? (
                        <View style={styles.pr}>
                          <Trophy color={colors.warning} size={14} />
                          <Text variant="caption" style={{ color: colors.warning }}>
                            Recorde: {prs.map((x) => PR_LABEL[x]).join(' e ')}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              );
            })}
            {!cardio ? <Button label="Série" variant="ghost" compact icon={Plus} onPress={() => addSet(slot)} /> : null}
            <LastTime exerciseId={mine[0]!.exercise_id} past={past} cardio={cardio} />
          </Card>
        );
      })}

      {picking ? (
        <ExercisePicker onPick={addExercise} onClose={() => setPicking(false)} />
      ) : (
        <Button label="Adicionar exercício" variant="secondary" icon={Plus} onPress={() => setPicking(true)} />
      )}
      {saveSet.isError || delSet.isError || finish.isError ? <Text tone="danger">Não foi possível salvar. Verifique a conexão.</Text> : null}

      {!finished ? (
        <Button
          label="Concluir treino"
          icon={Flag}
          loading={finish.isPending}
          disabled={done.length === 0}
          onPress={() =>
            confirmAction(
              'Concluir treino',
              sets.length > done.length ? `${sets.length - done.length} série(s) não marcada(s) serão descartadas.` : 'Tudo certo?',
              'Concluir',
              () => finish.mutate({ id, finished: true }),
            )
          }
        />
      ) : (
        <Button label="Reabrir para editar" variant="secondary" icon={RotateCcw} onPress={() => finish.mutate({ id, finished: false })} />
      )}
      <Button
        label="Excluir treino"
        variant="danger"
        icon={Trash2}
        onPress={() => confirmAction('Excluir treino', 'Apaga este treino e todas as séries.', 'Excluir', () => delSession.mutate(id, { onSuccess: back }))}
      />
      <Button label="Voltar" variant="secondary" icon={ArrowLeft} onPress={back} />
    </Screen>
  );
}

function LastTime({ exerciseId, past, cardio }: { exerciseId: string; past: { exercise_id: string; date: string; reps: number | null; weight_kg: number | null; duration_s: number | null; distance_m: number | null }[]; cardio: boolean }) {
  const mine = past.filter((h) => h.exercise_id === exerciseId);
  if (!mine.length) return null;
  const lastDate = mine.reduce((d, s) => (s.date > d ? s.date : d), '');
  const last = mine.filter((s) => s.date === lastDate);
  const text = cardio
    ? last.map((s) => `${s.duration_s ? formatDuration(s.duration_s) : '—'}${s.distance_m ? ` · ${(s.distance_m / 1000).toLocaleString('pt-BR')} km` : ''}`).join(', ')
    : last.map((s) => `${s.weight_kg ? formatKg(s.weight_kg) : '—'}×${s.reps ?? '—'}`).join(', ');
  return (
    <Text variant="caption" tone="faint">
      Última vez ({lastDate.slice(8, 10)}/{lastDate.slice(5, 7)}): {text}
    </Text>
  );
}

function Field({ label, value, onChange, onBlur }: { label: string; value: string; onChange: (t: string) => void; onBlur: () => void }) {
  return (
    <View style={styles.field}>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        onBlur={onBlur}
        keyboardType="decimal-pad"
        selectTextOnFocus
        style={styles.input}
        placeholder="—"
        placeholderTextColor={colors.textFaint}
      />
      <Text variant="caption" tone="faint">
        {label}
      </Text>
    </View>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ alignItems: 'center', flex: 1 }}>
      <Text variant="title">{value}</Text>
      <Text variant="caption" tone="muted">
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', justifyContent: 'space-between' },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 4 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  input: {
    width: 62,
    textAlign: 'center',
    backgroundColor: colors.surface2,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    fontFamily: fonts.medium,
    fontSize: fontSize.md,
    paddingVertical: 6,
  },
  check: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  meta: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingLeft: 30 },
  pr: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
