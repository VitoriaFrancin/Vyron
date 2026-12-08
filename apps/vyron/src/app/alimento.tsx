import { foodInputSchema, MEAL_LABEL, MEALS, type Meal, mealForHour, nutrientsFor, searchFoods, today as todayIn, toLocal, civilToIso } from '@vyron/core';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Check, Plus, Search } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { TextInput } from '@/ui/components/TextInput';

import { type Food, useAddEntries, useCreateFood, useFoods } from '@/features/nutrition/api';
import { useProfile } from '@/features/profile/useProfile';
import { Button, Card, Chip, Screen, Text, TextField } from '@/ui/components';
import { colors, fonts, fontSize, radius, space } from '@/ui/tokens';

const num = (t: string) => Number(t.replace(',', '.'));
const fmt = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });

export default function AlimentoScreen() {
  const params = useLocalSearchParams<{ meal?: Meal; date?: string }>();
  const tz = useProfile().data?.timezone ?? 'America/Sao_Paulo';
  const foods = useFoods();
  const add = useAddEntries();
  const [q, setQ] = useState('');
  const [food, setFood] = useState<Food | null>(null);
  const [grams, setGrams] = useState('100');
  const [meal, setMeal] = useState<Meal>(params.meal ?? mealForHour(toLocal(new Date(), tz).hour));
  const [creating, setCreating] = useState(false);
  const date = params.date ?? civilToIso(todayIn(tz));
  const back = () => (router.canGoBack() ? router.back() : router.replace('/alimentacao'));

  const results = searchFoods(foods.data ?? [], q, 30);
  const g = num(grams);
  const preview = food && g > 0 ? nutrientsFor(food, g) : null;

  function pick(f: Food) {
    setFood(f);
    setGrams(f.portion_g ? fmt(f.portion_g) : '100');
  }

  return (
    <Screen title="Adicionar alimento">
      <View style={styles.chips}>
        {MEALS.map((m) => (
          <Chip key={m} label={MEAL_LABEL[m]} selected={meal === m} onPress={() => setMeal(m)} />
        ))}
      </View>

      {food ? (
        <Card title={food.user_id ? 'Seu alimento' : 'Tabela TACO'} highlight>
          <Text variant="heading">{food.name}</Text>
          <Text variant="caption" tone="faint">
            Por 100 g: {fmt(food.kcal)} kcal · P {fmt(food.protein_g)} · C {fmt(food.carbs_g)} · G {fmt(food.fat_g)}
          </Text>
          <View style={styles.row}>
            <TextInput accessibilityLabel="Quantidade em gramas" value={grams} onChangeText={setGrams} keyboardType="decimal-pad" selectTextOnFocus style={styles.input} autoFocus />
            <Text tone="muted">gramas</Text>
          </View>
          <View style={styles.chips}>
            {food.portion_name && food.portion_g ? (
              <Chip label={`${food.portion_name} (${fmt(food.portion_g)} g)`} selected={g === food.portion_g} onPress={() => setGrams(fmt(food.portion_g!))} />
            ) : null}
            {[50, 100, 150, 200].map((v) => (
              <Chip key={v} label={`${v} g`} selected={g === v} onPress={() => setGrams(String(v))} />
            ))}
          </View>
          {preview ? (
            <Text>
              {preview.kcal} kcal · P {fmt(preview.protein_g)} g · C {fmt(preview.carbs_g)} g · G {fmt(preview.fat_g)} g
            </Text>
          ) : null}
          {add.isError ? <Text tone="danger">Não foi possível registrar.</Text> : null}
          <Button
            label={`Adicionar em ${MEAL_LABEL[meal]}`}
            icon={Check}
            disabled={!(g > 0 && g <= 5000)}
            loading={add.isPending}
            onPress={() => add.mutate([{ date, meal, food, grams: g }], { onSuccess: back })}
          />
          <Button label="Escolher outro" variant="ghost" compact onPress={() => setFood(null)} />
        </Card>
      ) : creating ? (
        <NewFood
          initialName={q}
          onCreated={(f) => {
            setCreating(false);
            pick(f);
          }}
          onCancel={() => setCreating(false)}
        />
      ) : (
        <>
          <View style={styles.search}>
            <Search color={colors.textFaint} size={18} />
            <TextInput
              accessibilityLabel="Buscar alimento"
              value={q}
              onChangeText={setQ}
              placeholder="Buscar (ex.: arroz cozido, banana)"
              placeholderTextColor={colors.textFaint}
              style={styles.searchInput}
              autoFocus
            />
          </View>
          {foods.isPending ? <ActivityIndicator color={colors.accent} /> : null}
          {foods.isError ? <Text tone="danger">Não foi possível carregar os alimentos.</Text> : null}
          {q.trim() ? (
            <Card>
              {results.map((f) => (
                <Pressable key={f.id} accessibilityRole="button" onPress={() => pick(f)} style={styles.item}>
                  <View style={{ flex: 1 }}>
                    <Text>{f.name}</Text>
                    <Text variant="caption" tone="faint">
                      {fmt(f.kcal)} kcal/100 g{f.user_id ? ' · seu' : ''}
                    </Text>
                  </View>
                </Pressable>
              ))}
              {results.length === 0 ? <Text tone="muted">Nada encontrado na TACO nem nos seus alimentos.</Text> : null}
            </Card>
          ) : (
            <Text variant="caption" tone="faint">
              Base: Tabela Brasileira de Composição de Alimentos (TACO, 4ª ed., NEPA/UNICAMP) — 597 alimentos. Industrializados de marca não estão na TACO: cadastre pelo rótulo.
            </Text>
          )}
          <Button label="Cadastrar alimento (pelo rótulo)" variant="secondary" icon={Plus} onPress={() => setCreating(true)} />
        </>
      )}

      <Button label="Voltar" variant="secondary" icon={ArrowLeft} onPress={back} />
    </Screen>
  );
}

/** Alimento próprio. O rótulo brasileiro traz valores por porção; convertemos para 100 g. */
function NewFood({ initialName, onCreated, onCancel }: { initialName: string; onCreated: (f: Food) => void; onCancel: () => void }) {
  const create = useCreateFood();
  const [name, setName] = useState(initialName);
  const [portionName, setPortionName] = useState('');
  const [portionG, setPortionG] = useState('');
  const [kcal, setKcal] = useState('');
  const [prot, setProt] = useState('');
  const [carb, setCarb] = useState('');
  const [fat, setFat] = useState('');
  const base = num(portionG);
  const per100 = (v: string) => (base > 0 ? Math.round((num(v || '0') / base) * 1000) / 10 : NaN);
  const parsed = foodInputSchema.safeParse({
    name,
    kcal: per100(kcal),
    protein_g: per100(prot),
    carbs_g: per100(carb),
    fat_g: per100(fat),
    portion_name: portionName.trim() || null,
    portion_g: base > 0 ? base : null,
  });

  return (
    <Card title="Novo alimento" highlight>
      <TextField label="Nome" value={name} onChangeText={setName} maxLength={80} placeholder="Ex.: Iogurte natural Marca X" />
      <Text variant="caption" tone="faint">
        Copie da tabela nutricional da embalagem (valores da porção).
      </Text>
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <TextField label="Porção (g ou ml)" value={portionG} onChangeText={setPortionG} keyboardType="decimal-pad" placeholder="170" />
        </View>
        <View style={{ flex: 1 }}>
          <TextField label="Nome da porção" value={portionName} onChangeText={setPortionName} maxLength={30} placeholder="1 pote" />
        </View>
      </View>
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <TextField label="kcal" value={kcal} onChangeText={setKcal} keyboardType="decimal-pad" />
        </View>
        <View style={{ flex: 1 }}>
          <TextField label="Proteína (g)" value={prot} onChangeText={setProt} keyboardType="decimal-pad" />
        </View>
      </View>
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <TextField label="Carboidrato (g)" value={carb} onChangeText={setCarb} keyboardType="decimal-pad" />
        </View>
        <View style={{ flex: 1 }}>
          <TextField label="Gordura (g)" value={fat} onChangeText={setFat} keyboardType="decimal-pad" />
        </View>
      </View>
      {!parsed.success && name && portionG && kcal ? (
        <Text variant="caption" tone="danger">
          {parsed.error.issues[0]?.message ?? 'Confira os valores'}
        </Text>
      ) : null}
      {create.isError ? <Text tone="danger">Não foi possível salvar.</Text> : null}
      <View style={styles.row}>
        <Button label="Cancelar" variant="ghost" compact onPress={onCancel} />
        <Button
          label="Salvar alimento"
          compact
          disabled={!parsed.success}
          loading={create.isPending}
          onPress={() =>
            parsed.success &&
            create.mutate(parsed.data, { onSuccess: (id) => onCreated({ id, user_id: 'me', category: null, ...parsed.data }) })
          }
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md },
  input: {
    width: 110,
    textAlign: 'center',
    backgroundColor: colors.surface2,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    fontFamily: fonts.medium,
    fontSize: fontSize.lg,
    paddingVertical: space.sm,
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.surface2,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: space.md,
  },
  searchInput: { flex: 1, color: colors.text, fontFamily: fonts.regular, fontSize: fontSize.md, paddingVertical: space.md },
  item: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border },
});
