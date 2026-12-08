import { formatBRL, parseBRL } from '@vyron/core';
import { router } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { TextInput } from '@/ui/components/TextInput';

import { type Budget, type Category, useBudgets, useCategories, useSetBudget } from '@/features/finance/api';
import { Button, Card, Screen, Text } from '@/ui/components';
import { colors, fonts, fontSize, radius, space } from '@/ui/tokens';

export default function OrcamentosScreen() {
  const categories = useCategories();
  const budgets = useBudgets();
  const parents = (categories.data ?? []).filter((c) => c.kind === 'expense' && !c.parent_id);

  return (
    <Screen title="Limites mensais">
      <Text tone="muted">
        Valor máximo por mês em cada categoria. O limite de uma categoria inclui as subcategorias (ex.: Alimentação = Mercado + Restaurante + …). Deixe vazio para não
        controlar.
      </Text>
      {categories.isPending || budgets.isPending ? <ActivityIndicator color={colors.accent} /> : null}
      {categories.isError || budgets.isError ? <Text tone="danger">Não foi possível carregar.</Text> : null}
      {budgets.data ? (
        <Card>
          {parents.map((c) => (
            <BudgetRow key={c.id} category={c} budget={budgets.data.find((b) => b.category_id === c.id && b.month === null) ?? null} />
          ))}
        </Card>
      ) : null}
      <Button label="Voltar" variant="secondary" icon={ArrowLeft} onPress={() => (router.canGoBack() ? router.back() : router.replace('/financas'))} />
    </Screen>
  );
}

function BudgetRow({ category, budget }: { category: Category; budget: Budget | null }) {
  const set = useSetBudget();
  const initial = budget ? formatBRL(budget.limit_cents).replace(/^R\$\s?/, '') : '';
  const [text, setText] = useState(initial);
  const cents = text.trim() ? parseBRL(text) : null;
  const invalid = Boolean(text.trim()) && (cents === null || cents === 0);
  const changed = text.trim() !== initial;

  function commit() {
    if (!changed || invalid) return;
    set.mutate({ categoryId: category.id, limitCents: cents, existingId: budget?.id ?? null });
  }

  return (
    <View style={styles.row}>
      <View style={{ flex: 1 }}>
        <Text>{category.name}</Text>
        {invalid ? (
          <Text variant="caption" tone="danger">
            Use o formato 1.234,56
          </Text>
        ) : set.isError ? (
          <Text variant="caption" tone="danger">
            Não foi possível salvar
          </Text>
        ) : set.isSuccess && !changed ? (
          <Text variant="caption" tone="success">
            Salvo
          </Text>
        ) : null}
      </View>
      <TextInput
        accessibilityLabel={`Limite de ${category.name}`}
        value={text}
        onChangeText={setText}
        onBlur={commit}
        onSubmitEditing={commit}
        keyboardType="decimal-pad"
        placeholder="sem limite"
        placeholderTextColor={colors.textFaint}
        selectionColor={colors.accent}
        style={[styles.input, invalid && { borderColor: colors.danger }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 4 },
  input: {
    width: 130,
    textAlign: 'right',
    backgroundColor: colors.surface2,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    color: colors.text,
    fontFamily: fonts.regular,
    fontSize: fontSize.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
});
