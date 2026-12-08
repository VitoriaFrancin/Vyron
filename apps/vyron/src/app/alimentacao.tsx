import { addDays, civilFromIso, civilToIso, formatLongDate, fromLocal, MEAL_LABEL, MEALS, type Meal, sumNutrients, today as todayIn } from '@vyron/core';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, BarChart3, Check, ChevronLeft, ChevronRight, ClipboardList, Droplet, Plus, Star, Trash2, Undo2, X } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { TextInput } from '@/ui/components/TextInput';

import {
  type Entry,
  useAddEntries,
  useAddWater,
  useCreateSavedMeal,
  useDeleteEntry,
  useDeleteWater,
  useEntries,
  useFoods,
  useNutritionSettings,
  usePlan,
  usePlanChecks,
  useSavedMeals,
  useSaveNutritionSettings,
  useSetPlanCheck,
  useUpdateEntry,
  useWater,
} from '@/features/nutrition/api';
import { useProfile } from '@/features/profile/useProfile';
import { confirmAction } from '@/lib/confirm';
import { Button, Card, Chip, Dial, Screen, Text, TextField } from '@/ui/components';
import { colors, fonts, fontSize, radius, space } from '@/ui/tokens';

const fmt = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });

export default function AlimentacaoScreen() {
  const params = useLocalSearchParams<{ date?: string }>();
  const tz = useProfile().data?.timezone ?? 'America/Sao_Paulo';
  const todayIso = civilToIso(todayIn(tz));
  const [date, setDate] = useState(params.date ?? todayIso);
  const entries = useEntries(date, date);
  const water = useWater(date, date);
  const settings = useNutritionSettings();
  const plan = usePlan();
  const checks = usePlanChecks(date, date);
  const saved = useSavedMeals();
  const foods = useFoods();
  const addWater = useAddWater();
  const delWater = useDeleteWater();
  const setCheck = useSetPlanCheck();
  const addEntries = useAddEntries();
  const [editingGoals, setEditingGoals] = useState(false);
  const [favFor, setFavFor] = useState<Meal | null>(null);

  const shift = (d: number) => setDate(civilToIso(addDays(civilFromIso(date), d)));
  const total = sumNutrients(entries.data ?? []);
  const goal = settings.data?.kcal_goal ?? null;
  const waterMl = (water.data ?? []).reduce((s, w) => s + w.ml, 0);
  const waterGoal = settings.data?.water_goal_ml ?? 2000;
  const lastWater = water.data?.at(-1);

  function logSaved(mealId: string, meal: Meal) {
    const m = saved.data?.find((s) => s.id === mealId);
    if (!m || !foods.data) return;
    const rows = m.saved_meal_items.flatMap((i) => {
      const food = foods.data.find((f) => f.id === i.food_id);
      return food ? [{ date, meal, food, grams: i.grams }] : [];
    });
    if (rows.length) addEntries.mutate(rows);
    setFavFor(null);
  }

  return (
    <Screen title="Alimentação" subtitle={date === todayIso ? 'Hoje' : formatLongDate(fromLocal({ ...civilFromIso(date), hour: 12, minute: 0, second: 0 }, tz), tz)}>
      <View style={styles.between}>
        <Pressable accessibilityRole="button" accessibilityLabel="Dia anterior" onPress={() => shift(-1)} hitSlop={10}>
          <ChevronLeft color={colors.text} size={22} />
        </Pressable>
        {date !== todayIso ? (
          <Pressable accessibilityRole="button" onPress={() => setDate(todayIso)}>
            <Text variant="label" tone="accent">
              Voltar para hoje
            </Text>
          </Pressable>
        ) : (
          <View />
        )}
        <Pressable accessibilityRole="button" accessibilityLabel="Próximo dia" onPress={() => shift(1)} hitSlop={10} disabled={date >= todayIso}>
          <ChevronRight color={date >= todayIso ? colors.textFaint : colors.text} size={22} />
        </Pressable>
      </View>

      <Card highlight>
        <View style={styles.summary}>
          <Dial progress={goal ? Math.min(1, total.kcal / goal) : 0} size={120}>
            <Text variant="title">{total.kcal.toLocaleString('pt-BR')}</Text>
            <Text variant="caption" tone="muted">
              kcal
            </Text>
          </Dial>
          <View style={{ flex: 1, gap: 6 }}>
            {goal ? (
              <Text tone={total.kcal > goal * 1.1 ? 'danger' : 'default'}>
                {total.kcal <= goal ? `Faltam ${(goal - total.kcal).toLocaleString('pt-BR')} kcal` : `Passou ${(total.kcal - goal).toLocaleString('pt-BR')} kcal`}
              </Text>
            ) : (
              <Text tone="muted">Sem meta de calorias</Text>
            )}
            <Text variant="caption" tone="muted">
              Prot. {fmt(total.protein_g)} g · Carb. {fmt(total.carbs_g)} g · Gord. {fmt(total.fat_g)} g
            </Text>
            <Pressable accessibilityRole="button" onPress={() => setEditingGoals((v) => !v)} hitSlop={8}>
              <Text variant="label" tone="accent">
                {editingGoals ? 'Fechar metas' : 'Metas'}
              </Text>
            </Pressable>
          </View>
        </View>
        {editingGoals && settings.data ? <Goals initial={settings.data} onDone={() => setEditingGoals(false)} /> : null}
      </Card>

      <Card title="Água">
        <View style={styles.between}>
          <View style={styles.rowIcon}>
            <Droplet color={colors.accent} size={20} />
            <Text variant="heading">
              {fmt(waterMl / 1000)} / {fmt(waterGoal / 1000)} L
            </Text>
          </View>
          {lastWater ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`Desfazer ${lastWater.ml} ml`} onPress={() => delWater.mutate(lastWater.id)} hitSlop={8} style={styles.rowIcon}>
              <Undo2 color={colors.textMuted} size={16} />
              <Text variant="caption" tone="muted">
                {lastWater.ml} ml
              </Text>
            </Pressable>
          ) : null}
        </View>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${Math.min(100, (waterMl / waterGoal) * 100)}%` }]} />
        </View>
        <View style={styles.chips}>
          {[200, 300, 500].map((ml) => (
            <Button key={ml} label={`+${ml} ml`} variant="secondary" compact loading={addWater.isPending && addWater.variables?.ml === ml} onPress={() => addWater.mutate({ date, ml })} />
          ))}
        </View>
      </Card>

      {(plan.data ?? []).length ? (
        <Card
          title="Plano alimentar"
          right={
            <Pressable accessibilityRole="button" onPress={() => router.push('/plano')} hitSlop={8}>
              <Text variant="label" tone="accent">
                Editar
              </Text>
            </Pressable>
          }
        >
          {MEALS.map((meal) => {
            const items = plan.data!.filter((p) => p.meal === meal);
            if (!items.length) return null;
            return (
              <View key={meal} style={{ gap: 4 }}>
                <Text variant="overline" tone="faint">
                  {MEAL_LABEL[meal]}
                </Text>
                {items.map((it) => {
                  const c = checks.data?.find((x) => x.item_id === it.id);
                  return (
                    <View key={it.id} style={styles.planRow}>
                      <Text style={{ flex: 1 }} tone={c?.followed === false ? 'faint' : 'default'}>
                        {it.description}
                      </Text>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Não segui: ${it.description}`}
                        onPress={() => setCheck.mutate({ itemId: it.id, date, followed: c?.followed === false ? null : false })}
                        style={[styles.pill, c?.followed === false && { backgroundColor: colors.surface3, borderColor: colors.danger }]}
                        hitSlop={4}
                      >
                        <X color={c?.followed === false ? colors.danger : colors.textFaint} size={16} />
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Segui: ${it.description}`}
                        onPress={() => {
                          const on = c?.followed === true;
                          setCheck.mutate({ itemId: it.id, date, followed: on ? null : true });
                          if (!on && it.saved_meal_id) {
                            confirmAction('Registrar no diário?', 'Este item está ligado a uma refeição favorita. Registrar os alimentos dela agora?', 'Registrar', () =>
                              logSaved(it.saved_meal_id!, it.meal),
                            );
                          }
                        }}
                        style={[styles.pill, c?.followed === true && { backgroundColor: colors.accent, borderColor: colors.accent }]}
                        hitSlop={4}
                      >
                        <Check color={c?.followed === true ? colors.bg : colors.textFaint} size={16} />
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            );
          })}
        </Card>
      ) : null}

      {entries.isPending ? <ActivityIndicator color={colors.accent} /> : null}
      {entries.isError ? <Text tone="danger">Não foi possível carregar o diário.</Text> : null}

      {MEALS.map((meal) => {
        const list = (entries.data ?? []).filter((e) => e.meal === meal);
        const sub = sumNutrients(list);
        return (
          <Card
            key={meal}
            title={`${MEAL_LABEL[meal]}${list.length ? ` · ${sub.kcal} kcal` : ''}`}
            right={
              <View style={styles.rowIcon}>
                {saved.data?.length ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Favoritas em ${MEAL_LABEL[meal]}`} onPress={() => setFavFor(favFor === meal ? null : meal)} hitSlop={8}>
                    <Star color={favFor === meal ? colors.warning : colors.textMuted} size={18} />
                  </Pressable>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Adicionar em ${MEAL_LABEL[meal]}`}
                  onPress={() => router.push({ pathname: '/alimento', params: { meal, date } })}
                  hitSlop={8}
                >
                  <Plus color={colors.accent} size={20} />
                </Pressable>
              </View>
            }
          >
            {favFor === meal ? (
              <View style={styles.chips}>
                {saved.data!.map((s) => (
                  <Chip key={s.id} label={`★ ${s.name}`} onPress={() => logSaved(s.id, meal)} />
                ))}
              </View>
            ) : null}
            {list.map((e) => (
              <EntryRow key={e.id} entry={e} />
            ))}
            {list.length === 0 && favFor !== meal ? (
              <Text variant="caption" tone="faint">
                Nada registrado.
              </Text>
            ) : null}
            {list.length >= 2 && list.every((e) => e.food_id) ? <SaveAsFavorite meal={meal} entries={list} /> : null}
          </Card>
        );
      })}
      {addEntries.isError ? <Text tone="danger">Não foi possível registrar.</Text> : null}

      <View style={styles.grid}>
        <Button label="Plano" variant="secondary" icon={ClipboardList} onPress={() => router.push('/plano')} />
        <Button label="Semana" variant="secondary" icon={BarChart3} onPress={() => router.push('/nutricao-semana')} />
      </View>
      <Button label="Voltar" variant="secondary" icon={ArrowLeft} onPress={() => (router.canGoBack() ? router.back() : router.replace('/saude'))} />
    </Screen>
  );
}

function EntryRow({ entry }: { entry: Entry }) {
  const foods = useFoods();
  const update = useUpdateEntry();
  const del = useDeleteEntry();
  const [editing, setEditing] = useState(false);
  const [grams, setGrams] = useState(fmt(entry.grams));
  const g = Number(grams.replace(',', '.'));
  return (
    <View>
      <Pressable accessibilityRole="button" accessibilityHint="Editar quantidade" onPress={() => setEditing((v) => !v)} style={styles.entry}>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1}>{entry.name}</Text>
          <Text variant="caption" tone="faint">
            {fmt(entry.grams)} g · P {fmt(entry.protein_g)} · C {fmt(entry.carbs_g)} · G {fmt(entry.fat_g)}
          </Text>
        </View>
        <Text>{entry.kcal} kcal</Text>
      </Pressable>
      {editing ? (
        <View style={styles.editRow}>
          <TextInput
            accessibilityLabel="Gramas"
            value={grams}
            onChangeText={setGrams}
            keyboardType="decimal-pad"
            style={styles.input}
            selectTextOnFocus
          />
          <Text variant="caption" tone="faint">
            g
          </Text>
          <View style={{ flex: 1 }} />
          <Pressable accessibilityRole="button" accessibilityLabel="Excluir" onPress={() => del.mutate(entry.id)} hitSlop={8}>
            <Trash2 color={colors.textMuted} size={18} />
          </Pressable>
          <Button
            label="Salvar"
            compact
            disabled={!(g > 0 && g <= 5000)}
            loading={update.isPending}
            onPress={() => update.mutate({ entry, grams: g, food: foods.data?.find((f) => f.id === entry.food_id) }, { onSuccess: () => setEditing(false) })}
          />
        </View>
      ) : null}
    </View>
  );
}

function SaveAsFavorite({ meal, entries }: { meal: Meal; entries: Entry[] }) {
  const create = useCreateSavedMeal();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  if (create.isSuccess) {
    return (
      <Text variant="caption" tone="success">
        Salva nas favoritas ★
      </Text>
    );
  }
  return open ? (
    <View style={styles.editRow}>
      <View style={{ flex: 1 }}>
        <TextField label="Nome da favorita" value={name} onChangeText={setName} maxLength={60} placeholder="Ex.: Café padrão" />
      </View>
      <Button
        label="Salvar"
        compact
        disabled={!name.trim()}
        loading={create.isPending}
        onPress={() => create.mutate({ name: name.trim(), meal, items: entries.map((e) => ({ food_id: e.food_id!, grams: e.grams })) })}
      />
    </View>
  ) : (
    <Pressable accessibilityRole="button" onPress={() => setOpen(true)} hitSlop={6}>
      <Text variant="caption" tone="accent">
        ★ Salvar esta refeição como favorita
      </Text>
    </Pressable>
  );
}

function Goals({ initial, onDone }: { initial: { kcal_goal: number | null; water_goal_ml: number }; onDone: () => void }) {
  const save = useSaveNutritionSettings();
  const [kcal, setKcal] = useState(initial.kcal_goal ? String(initial.kcal_goal) : '');
  const [water, setWater] = useState(String(initial.water_goal_ml / 1000).replace('.', ','));
  const k = kcal.trim() ? Math.round(Number(kcal)) : null;
  const w = Math.round(Number(water.replace(',', '.')) * 1000);
  const valid = (k === null || (k >= 500 && k <= 10000)) && w >= 250 && w <= 10000;
  return (
    <View style={{ gap: space.md }}>
      <View style={styles.editRow}>
        <View style={{ flex: 1 }}>
          <TextField label="Calorias por dia" value={kcal} onChangeText={setKcal} keyboardType="number-pad" placeholder="Sem meta" />
        </View>
        <View style={{ flex: 1 }}>
          <TextField label="Água por dia (L)" value={water} onChangeText={setWater} keyboardType="decimal-pad" placeholder="2" />
        </View>
      </View>
      <Text variant="caption" tone="faint">
        Use a meta que você combinou com sua nutricionista. O Vyron não calcula meta por conta própria.
      </Text>
      {save.isError ? <Text tone="danger">Não foi possível salvar.</Text> : null}
      <Button label="Salvar metas" compact disabled={!valid} loading={save.isPending} onPress={() => save.mutate({ kcal_goal: k, water_goal_ml: w }, { onSuccess: onDone })} />
    </View>
  );
}

const styles = StyleSheet.create({
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  rowIcon: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  summary: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  track: { height: 8, borderRadius: radius.pill, backgroundColor: colors.surface3, overflow: 'hidden' },
  fill: { height: 8, borderRadius: radius.pill, backgroundColor: colors.accent },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  grid: { flexDirection: 'row', gap: space.md },
  planRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 2 },
  pill: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  entry: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 6 },
  editRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md, paddingBottom: space.sm },
  input: {
    width: 80,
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
});
