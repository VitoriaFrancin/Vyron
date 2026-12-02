import { describe, expect, it } from 'vitest';

import { foodInputSchema, mealForHour, nutrientsFor, searchFoods, sumNutrients, weeklySummary, withinGoal } from './nutrition.ts';

describe('nutrição', () => {
  const arroz = { name: 'Arroz, integral, cozido', kcal: 124, protein_g: 2.6, carbs_g: 25.8, fat_g: 1.0 };

  it('nutrientes por quantidade e soma', () => {
    expect(nutrientsFor(arroz, 150)).toEqual({ kcal: 186, protein_g: 3.9, carbs_g: 38.7, fat_g: 1.5 });
    expect(sumNutrients([nutrientsFor(arroz, 150), nutrientsFor(arroz, 50)])).toEqual({ kcal: 248, protein_g: 5.2, carbs_g: 51.6, fat_g: 2 });
  });

  it('busca sem acento, todas as palavras, começo do nome primeiro', () => {
    const foods = [{ name: 'Feijão, carioca, cozido' }, { name: 'Pão, trigo, francês' }, { name: 'Arroz, integral, cozido' }, { name: 'Farinha de arroz' }];
    expect(searchFoods(foods, 'feijao').map((f) => f.name)).toEqual(['Feijão, carioca, cozido']);
    expect(searchFoods(foods, 'arroz').map((f) => f.name)).toEqual(['Arroz, integral, cozido', 'Farinha de arroz']);
    expect(searchFoods(foods, 'arroz cozido').map((f) => f.name)).toEqual(['Arroz, integral, cozido']);
    expect(searchFoods(foods, '  ')).toEqual([]);
  });

  it('alimento próprio: macros não passam de 100 g e porção precisa de gramas', () => {
    const base = { name: 'Whey', kcal: 400, protein_g: 80, carbs_g: 10, fat_g: 5, portion_name: null, portion_g: null };
    expect(foodInputSchema.safeParse(base).success).toBe(true);
    expect(foodInputSchema.safeParse({ ...base, carbs_g: 30 }).success).toBe(false);
    expect(foodInputSchema.safeParse({ ...base, portion_name: '1 scoop' }).success).toBe(false);
  });

  it('refeição pelo horário e meta com 10% de margem', () => {
    expect([7, 12, 16, 20, 23].map(mealForHour)).toEqual(['cafe', 'almoco', 'lanche', 'jantar', 'ceia']);
    expect(withinGoal(1900, 2000)).toBe(true);
    expect(withinGoal(2250, 2000)).toBe(false);
  });

  it('resumo semanal ignora dias sem registro nas médias', () => {
    const today = { year: 2026, month: 12, day: 7 };
    const r = weeklySummary(
      [
        { date: '2026-12-01', kcal: 2000, water_ml: 2000, plan_total: 5, plan_followed: 4, has_food: true },
        { date: '2026-12-02', kcal: 2500, water_ml: 1000, plan_total: 5, plan_followed: 2, has_food: true },
        { date: '2026-12-07', kcal: 0, water_ml: 2500, plan_total: 0, plan_followed: 0, has_food: false },
        { date: '2026-11-20', kcal: 9999, water_ml: 0, plan_total: 0, plan_followed: 0, has_food: true }, // fora da semana
      ],
      today,
      2000,
      2000,
    );
    expect(r.loggedDays).toBe(2);
    expect(r.avgKcal).toBe(2250);
    expect(r.daysWithinGoal).toBe(1);
    expect(r.daysWaterGoal).toBe(2);
    expect(r.avgWaterMl).toBe(786);
    expect(r.planAdherence).toBe(0.6);
  });
});
