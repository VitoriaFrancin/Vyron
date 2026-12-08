import { type Meal, nutrientsFor, type Per100 } from '@vyron/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

export type Food = Per100 & { id: string; user_id: string | null; name: string; category: string | null; portion_name: string | null; portion_g: number | null };
export type Entry = { id: string; local_date: string; meal: Meal; food_id: string | null; name: string; grams: number; kcal: number; protein_g: number; carbs_g: number; fat_g: number };
export type Water = { id: string; local_date: string; ml: number; created_at: string };
export type SavedMeal = { id: string; name: string; meal: Meal | null; saved_meal_items: { food_id: string; grams: number }[] };
export type PlanItem = { id: string; meal: Meal; description: string; saved_meal_id: string | null; position: number };
export type PlanCheck = { item_id: string; local_date: string; followed: boolean };
export type NutritionSettings = { kcal_goal: number | null; water_goal_ml: number };

const n = (v: unknown) => Number(v ?? 0);
const normFood = (f: Food): Food => ({
  ...f,
  kcal: n(f.kcal),
  protein_g: n(f.protein_g),
  carbs_g: n(f.carbs_g),
  fat_g: n(f.fat_g),
  portion_g: f.portion_g === null ? null : n(f.portion_g),
});
const normEntry = (e: Entry): Entry => ({ ...e, grams: n(e.grams), protein_g: n(e.protein_g), carbs_g: n(e.carbs_g), fat_g: n(e.fat_g) });

/** Tabela TACO + alimentos próprios (≈600 linhas; carrega uma vez e busca no aparelho). */
export function useFoods() {
  return useQuery({
    queryKey: ['nut', 'foods'],
    staleTime: 60 * 60_000,
    queryFn: async (): Promise<Food[]> => {
      const out: Food[] = [];
      for (let page = 0; page < 5; page++) {
        const { data, error } = await supabase
          .from('foods')
          .select('id, user_id, name, category, kcal, protein_g, carbs_g, fat_g, portion_name, portion_g')
          .is('archived_at', null)
          .order('name')
          .range(page * 1000, page * 1000 + 999);
        if (error) throw error;
        out.push(...(data as Food[]).map(normFood));
        if (data.length < 1000) break;
      }
      return out;
    },
  });
}

export function useCreateFood() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: Per100 & { name: string; portion_name: string | null; portion_g: number | null }) => {
      const { data, error } = await supabase.from('foods').insert({ ...input, source: 'user' }).select('id').single();
      if (error) throw error;
      return (data as { id: string }).id;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['nut', 'foods'] }),
  });
}

export function useEntries(from: string, to: string) {
  return useQuery({
    queryKey: ['nut', 'entries', from, to],
    queryFn: async (): Promise<Entry[]> => {
      const { data, error } = await supabase
        .from('food_entries')
        .select('id, local_date, meal, food_id, name, grams, kcal, protein_g, carbs_g, fat_g')
        .gte('local_date', from)
        .lte('local_date', to)
        .order('created_at');
      if (error) throw error;
      return (data as Entry[]).map(normEntry);
    },
  });
}

/** Registra alimentos (com os nutrientes calculados na hora, guardados como cópia). */
export function useAddEntries() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (rows: { date: string; meal: Meal; food: Food; grams: number }[]) => {
      const { error } = await supabase.from('food_entries').insert(
        rows.map((r) => ({ local_date: r.date, meal: r.meal, food_id: r.food.id, name: r.food.name.slice(0, 120), grams: r.grams, ...nutrientsFor(r.food, r.grams) })),
      );
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['nut'] }),
  });
}

export function useUpdateEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ entry, grams, food }: { entry: Entry; grams: number; food: Food | undefined }) => {
      // sem o alimento (apagado), escala os valores guardados
      const values = food
        ? nutrientsFor(food, grams)
        : nutrientsFor({ kcal: (entry.kcal / entry.grams) * 100, protein_g: (entry.protein_g / entry.grams) * 100, carbs_g: (entry.carbs_g / entry.grams) * 100, fat_g: (entry.fat_g / entry.grams) * 100 }, grams);
      const { error } = await supabase.from('food_entries').update({ grams, ...values }).eq('id', entry.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['nut'] }),
  });
}

export function useDeleteEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('food_entries').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['nut'] }),
  });
}

export function useWater(from: string, to: string) {
  return useQuery({
    queryKey: ['nut', 'water', from, to],
    queryFn: async (): Promise<Water[]> => {
      const { data, error } = await supabase.from('water_logs').select('id, local_date, ml, created_at').gte('local_date', from).lte('local_date', to).order('created_at');
      if (error) throw error;
      return data as Water[];
    },
  });
}

export function useAddWater() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ date, ml }: { date: string; ml: number }): Promise<string> => {
      const { data, error } = await supabase.from('water_logs').insert({ local_date: date, ml }).select('id').single();
      if (error) throw error;
      return (data as { id: string }).id;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['nut'] }),
  });
}

export function useDeleteWater() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('water_logs').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['nut'] }),
  });
}

export function useNutritionSettings() {
  return useQuery({
    queryKey: ['nut', 'settings'],
    queryFn: async (): Promise<NutritionSettings> => {
      const { data, error } = await supabase.from('nutrition_settings').select('kcal_goal, water_goal_ml').maybeSingle();
      if (error) throw error;
      return { kcal_goal: data?.kcal_goal ?? null, water_goal_ml: data?.water_goal_ml ?? 2000 };
    },
  });
}

export function useSaveNutritionSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (s: NutritionSettings) => {
      const { error } = await supabase.from('nutrition_settings').upsert(s);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['nut', 'settings'] }),
  });
}

export function useSavedMeals() {
  return useQuery({
    queryKey: ['nut', 'saved'],
    queryFn: async (): Promise<SavedMeal[]> => {
      const { data, error } = await supabase.from('saved_meals').select('id, name, meal, saved_meal_items(food_id, grams)').order('name');
      if (error) throw error;
      return (data as SavedMeal[]).map((m) => ({ ...m, saved_meal_items: m.saved_meal_items.map((i) => ({ ...i, grams: n(i.grams) })) }));
    },
  });
}

export function useCreateSavedMeal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ name, meal, items }: { name: string; meal: Meal | null; items: { food_id: string; grams: number }[] }) => {
      const { data, error } = await supabase.from('saved_meals').insert({ name, meal }).select('id').single();
      if (error) throw error;
      const id = (data as { id: string }).id;
      const ins = await supabase.from('saved_meal_items').insert(items.map((i) => ({ ...i, saved_meal_id: id })));
      if (ins.error) {
        await supabase.from('saved_meals').delete().eq('id', id);
        throw ins.error;
      }
      return id;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['nut', 'saved'] }),
  });
}

export function useDeleteSavedMeal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('saved_meals').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['nut'] }),
  });
}

export function usePlan() {
  return useQuery({
    queryKey: ['nut', 'plan'],
    queryFn: async (): Promise<PlanItem[]> => {
      const { data, error } = await supabase.from('diet_plan_items').select('id, meal, description, saved_meal_id, position').is('archived_at', null).order('position').order('created_at');
      if (error) throw error;
      return data as PlanItem[];
    },
  });
}

export function useSavePlanItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, item }: { id: string | null; item: Omit<PlanItem, 'id'> }) => {
      const { error } = id ? await supabase.from('diet_plan_items').update(item).eq('id', id) : await supabase.from('diet_plan_items').insert(item);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['nut', 'plan'] }),
  });
}

/** Tira o item do plano (as marcações antigas ficam para o histórico de adesão). */
export function useArchivePlanItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('diet_plan_items').update({ archived_at: new Date().toISOString() }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['nut', 'plan'] }),
  });
}

export function usePlanChecks(from: string, to: string) {
  return useQuery({
    queryKey: ['nut', 'checks', from, to],
    queryFn: async (): Promise<PlanCheck[]> => {
      const { data, error } = await supabase.from('diet_plan_checks').select('item_id, local_date, followed').gte('local_date', from).lte('local_date', to);
      if (error) throw error;
      return data as PlanCheck[];
    },
  });
}

/** Marca o item do plano no dia (true = segui, false = não segui, null = desmarca). */
export function useSetPlanCheck() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ itemId, date, followed }: { itemId: string; date: string; followed: boolean | null }) => {
      const { error } =
        followed === null
          ? await supabase.from('diet_plan_checks').delete().eq('item_id', itemId).eq('local_date', date)
          : await supabase.from('diet_plan_checks').upsert({ item_id: itemId, local_date: date, followed }, { onConflict: 'item_id,local_date' });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['nut', 'checks'] }),
  });
}
