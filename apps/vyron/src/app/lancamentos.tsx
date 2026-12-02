import {
  civilToIso,
  daysInMonth,
  formatBRL,
  today as todayIn,
} from "@vyron/core";
import { router } from "expo-router";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Plus,
} from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";

import {
  type Transaction,
  useCategories,
  useDeleteTransaction,
  useSetTransactionCategory,
  useTransactions,
} from "@/features/finance/api";
import { CategoryPicker } from "@/features/finance/CategoryPicker";
import { TransactionRow } from "@/features/finance/TransactionRow";
import { useProfile } from "@/features/profile/useProfile";
import { confirmAction } from "@/lib/confirm";
import { Button, Card, Chip, Screen, Text } from "@/ui/components";
import { colors, space } from "@/ui/tokens";

const MONTHS = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];
type Filter = "all" | "expense" | "income";

export default function LancamentosScreen() {
  const tz = useProfile().data?.timezone ?? "America/Sao_Paulo";
  const t = todayIn(tz);
  const [ym, setYm] = useState({ year: t.year, month: t.month });
  const [filter, setFilter] = useState<Filter>("all");
  const from = civilToIso({ ...ym, day: 1 });
  const to = civilToIso({ ...ym, day: daysInMonth(ym.year, ym.month) });
  const tx = useTransactions(from, to);
  const categories = useCategories();
  const del = useDeleteTransaction();
  const setCat = useSetTransactionCategory();
  const [editing, setEditing] = useState<string | null>(null);
  const catName = new Map((categories.data ?? []).map((c) => [c.id, c.name]));

  const shift = (n: number) =>
    setYm(({ year, month }) => {
      const m0 = month - 1 + n;
      return {
        year: year + Math.floor(m0 / 12),
        month: (((m0 % 12) + 12) % 12) + 1,
      };
    });

  const rows = (tx.data ?? []).filter(
    (r) => filter === "all" || r.type === filter,
  );
  const income = (tx.data ?? [])
    .filter((r) => r.type === "income")
    .reduce((s, r) => s + r.amount_cents, 0);
  const expense = (tx.data ?? [])
    .filter((r) => r.type === "expense")
    .reduce((s, r) => s + r.amount_cents, 0);

  return (
    <Screen
      title="Lançamentos"
      right={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Novo lançamento"
          onPress={() => router.push("/lancamento")}
          style={styles.add}
        >
          <Plus color={colors.text} size={20} />
        </Pressable>
      }
    >
      <View style={styles.monthNav}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Mês anterior"
          onPress={() => shift(-1)}
          hitSlop={10}
        >
          <ChevronLeft color={colors.text} size={22} />
        </Pressable>
        <Text variant="heading">
          {MONTHS[ym.month - 1]} {ym.year}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Próximo mês"
          onPress={() => shift(1)}
          hitSlop={10}
        >
          <ChevronRight color={colors.text} size={22} />
        </Pressable>
      </View>

      <Card>
        <View style={styles.between}>
          <Text tone="muted">Receitas</Text>
          <Text tone="success">{formatBRL(income)}</Text>
        </View>
        <View style={styles.between}>
          <Text tone="muted">Despesas (por data da compra)</Text>
          <Text>{formatBRL(expense)}</Text>
        </View>
        <View style={styles.between}>
          <Text variant="label">Resultado</Text>
          <Text
            variant="label"
            tone={income - expense < 0 ? "danger" : "success"}
          >
            {formatBRL(income - expense)}
          </Text>
        </View>
      </Card>

      <View style={styles.chips}>
        <Chip
          label="Tudo"
          selected={filter === "all"}
          onPress={() => setFilter("all")}
        />
        <Chip
          label="Despesas"
          selected={filter === "expense"}
          onPress={() => setFilter("expense")}
        />
        <Chip
          label="Receitas"
          selected={filter === "income"}
          onPress={() => setFilter("income")}
        />
      </View>

      <Card>
        {tx.isPending ? <ActivityIndicator color={colors.accent} /> : null}
        {tx.isError ? (
          <Text tone="danger">Não foi possível carregar.</Text>
        ) : null}
        {tx.data && rows.length === 0 ? (
          <Text tone="muted">Nada neste mês.</Text>
        ) : null}
        {rows.map((r) => (
          <View key={r.id}>
            <Pressable
              accessibilityRole="button"
              accessibilityHint="Mudar categoria"
              disabled={r.type === "transfer" || r.type === "card_payment"}
              onPress={() => setEditing(editing === r.id ? null : r.id)}
            >
              <TransactionRow
                tx={r}
                categoryName={
                  r.category_id ? catName.get(r.category_id) : undefined
                }
                onDelete={() =>
                  confirmAction(
                    "Excluir lançamento",
                    r.installment_plan_id
                      ? "É uma compra parcelada: todas as parcelas serão excluídas."
                      : `Excluir "${r.description}"?`,
                    "Excluir",
                    () => del.mutate(r),
                  )
                }
              />
            </Pressable>
            {editing === r.id ? (
              <CategoryEdit
                tx={r}
                categories={categories.data ?? []}
                onPick={(id) =>
                  setCat.mutate(
                    { tx: r, categoryId: id },
                    { onSuccess: () => setEditing(null) },
                  )
                }
              />
            ) : null}
          </View>
        ))}
      </Card>
      {del.isError || setCat.isError ? (
        <Text tone="danger">Não foi possível concluir.</Text>
      ) : null}

      <Button
        label="Voltar"
        variant="secondary"
        icon={ArrowLeft}
        onPress={() =>
          router.canGoBack() ? router.back() : router.replace("/financas")
        }
      />
    </Screen>
  );
}

function CategoryEdit({
  tx,
  categories,
  onPick,
}: {
  tx: Transaction;
  categories: Parameters<typeof CategoryPicker>[0]["categories"];
  onPick: (id: string | null) => void;
}) {
  return (
    <View style={{ paddingVertical: space.sm, paddingLeft: 30 }}>
      <CategoryPicker
        categories={categories}
        kind={tx.type === "income" ? "income" : "expense"}
        value={tx.category_id}
        onChange={onPick}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  add: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.petrol,
    alignItems: "center",
    justifyContent: "center",
  },
  monthNav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  between: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  chips: { flexDirection: "row", gap: space.sm },
});
