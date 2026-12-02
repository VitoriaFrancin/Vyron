import { z } from 'zod';

import { addDays, type CivilDate, civilToIso } from '../planner/time.ts';

export const MEALS = ['cafe', 'almoco', 'lanche', 'jantar', 'ceia'] as const;
export type Meal = (typeof MEALS)[number];
export const MEAL_LABEL: Record<Meal, string> = { cafe: 'Café da manhã', almoco: 'Almoço', lanche: 'Lanche', jantar: 'Jantar', ceia: 'Ceia' };

/** Refeição sugerida pelo horário local (para já abrir no lugar certo). */
export function mealForHour(hour: number): Meal {
  if (hour < 10) return 'cafe';
  if (hour < 15) return 'almoco';
  if (hour < 18) return 'lanche';
  if (hour < 22) return 'jantar';
  return 'ceia';
}

const g = z.number().min(0).max(100);
/** Alimento próprio: valores por 100 g (como na TACO) e, opcionalmente, uma porção caseira. */
export const foodInputSchema = z
  .object({
    name: z.string().trim().min(1, 'Informe o nome').max(80),
    kcal: z.number().min(0).max(900),
    protein_g: g,
    carbs_g: g,
    fat_g: g,
    portion_name: z.string().trim().max(30).nullable(),
    portion_g: z.number().positive().max(2000).nullable(),
  })
  .refine((f) => f.protein_g + f.carbs_g + f.fat_g <= 100, { message: 'Proteína + carboidrato + gordura passam de 100 g', path: ['fat_g'] })
  .refine((f) => (f.portion_name ? f.portion_g !== null : true), { message: 'Informe quantos gramas tem a porção', path: ['portion_g'] });

export type Per100 = { kcal: number; protein_g: number; carbs_g: number; fat_g: number };
export type Nutrients = { kcal: number; protein_g: number; carbs_g: number; fat_g: number };

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Nutrientes de uma quantidade (g) de um alimento dado por 100 g. kcal inteiro, macros com 1 casa. */
export function nutrientsFor(food: Per100, grams: number): Nutrients {
  const k = grams / 100;
  return { kcal: Math.round(food.kcal * k), protein_g: r1(food.protein_g * k), carbs_g: r1(food.carbs_g * k), fat_g: r1(food.fat_g * k) };
}

export function sumNutrients(items: Nutrients[]): Nutrients {
  const t = items.reduce((a, b) => ({ kcal: a.kcal + b.kcal, protein_g: a.protein_g + b.protein_g, carbs_g: a.carbs_g + b.carbs_g, fat_g: a.fat_g + b.fat_g }), {
    kcal: 0,
    protein_g: 0,
    carbs_g: 0,
    fat_g: 0,
  });
  return { kcal: Math.round(t.kcal), protein_g: r1(t.protein_g), carbs_g: r1(t.carbs_g), fat_g: r1(t.fat_g) };
}

/** Busca sem acento e sem diferenciar maiúsculas; todas as palavras precisam aparecer. Começo do nome pesa mais. */
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export function searchFoods<T extends { name: string }>(foods: T[], query: string, limit = 30): T[] {
  const words = fold(query).split(/[\s,]+/).filter(Boolean);
  if (!words.length) return [];
  const scored: { f: T; score: number }[] = [];
  for (const f of foods) {
    const n = fold(f.name);
    if (!words.every((w) => n.includes(w))) continue;
    scored.push({ f, score: (n.startsWith(words[0]!) ? 0 : 10) + n.length / 100 });
  }
  return scored.sort((a, b) => a.score - b.score).slice(0, limit).map((x) => x.f);
}

/** Dentro da meta de calorias: até 10% para cima ou para baixo. */
export const withinGoal = (kcal: number, goal: number) => Math.abs(kcal - goal) <= goal * 0.1;

export type DayNutrition = { date: string; kcal: number; water_ml: number; plan_total: number; plan_followed: number; has_food: boolean };

/**
 * Resumo da semana (7 dias até `today`). Médias consideram só dias com registro de comida,
 * para um dia esquecido não puxar a média para baixo.
 */
export function weeklySummary(days: DayNutrition[], today: CivilDate, kcalGoal: number | null, waterGoalMl: number) {
  const dates = Array.from({ length: 7 }, (_, i) => civilToIso(addDays(today, i - 6)));
  const byDate = new Map(days.map((d) => [d.date, d]));
  const week = dates.map((d) => byDate.get(d) ?? { date: d, kcal: 0, water_ml: 0, plan_total: 0, plan_followed: 0, has_food: false });
  const logged = week.filter((d) => d.has_food);
  const planTotal = week.reduce((s, d) => s + d.plan_total, 0);
  return {
    days: week,
    loggedDays: logged.length,
    avgKcal: logged.length ? Math.round(logged.reduce((s, d) => s + d.kcal, 0) / logged.length) : null,
    daysWithinGoal: kcalGoal ? logged.filter((d) => withinGoal(d.kcal, kcalGoal)).length : null,
    avgWaterMl: Math.round(week.reduce((s, d) => s + d.water_ml, 0) / 7),
    daysWaterGoal: week.filter((d) => d.water_ml >= waterGoalMl).length,
    planAdherence: planTotal ? week.reduce((s, d) => s + d.plan_followed, 0) / planTotal : null,
  };
}
