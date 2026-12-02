import { addDays, civilToIso, daysInMonth, financeOverview, formatBRL, statementByKey, statementFor, today as todayIn } from '@vyron/core';
import { router } from 'expo-router';
import { BarChart3, CalendarClock, ChevronRight, CreditCard, FileUp, Landmark, ListOrdered, PiggyBank, Plus, Repeat, Target } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import {
  useAccounts,
  useBalances,
  useBudgets,
  useCards,
  useCategories,
  useGoalsThisMonth,
  useOpenBills,
  useRecurring,
  useStatements,
  useTransactions,
} from '@/features/finance/api';
import { TransactionRow } from '@/features/finance/TransactionRow';
import { useProfile } from '@/features/profile/useProfile';
import { BigNumber, Button, Card, Screen, splitMoney, Text } from '@/ui/components';
import { colors, radius, space } from '@/ui/tokens';

export default function FinancasScreen() {
  const tz = useProfile().data?.timezone ?? 'America/Sao_Paulo';
  const today = todayIn(tz);
  const monthStart = { ...today, day: 1 };
  const monthEnd = civilToIso({ ...today, day: daysInMonth(today.year, today.month) });
  const lastMonthStart = civilToIso({ ...addDays(monthStart, -1), day: 1 });

  const accounts = useAccounts();
  const balances = useBalances();
  const recurring = useRecurring();
  const cards = useCards();
  const statements = useStatements();
  const bills = useOpenBills();
  const tx = useTransactions(lastMonthStart, monthEnd);
  const categories = useCategories();
  const budgets = useBudgets();
  const goals = useGoalsThisMonth(civilToIso(monthStart), monthEnd);
  const [showParts, setShowParts] = useState(false);

  const all = [accounts, balances, recurring, cards, statements, bills, tx, categories, budgets, goals];
  const loading = all.some((q) => q.isPending);
  const failed = all.some((q) => q.isError);

  if (loading) {
    return (
      <Screen title="Finanças">
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }
  if (failed) {
    return (
      <Screen title="Finanças">
        <Card>
          <Text tone="danger">Não foi possível carregar suas finanças. Verifique a conexão.</Text>
          <Button label="Tentar de novo" variant="secondary" onPress={() => all.forEach((q) => q.refetch())} />
        </Card>
      </Screen>
    );
  }

  const noAccounts = (balances.data ?? []).length === 0 && (cards.data ?? []).length === 0;
  if (noAccounts) {
    return (
      <Screen title="Finanças">
        <Card title="Comece por aqui">
          <Text>Cadastre suas contas (com o saldo de hoje) e seus cartões. A partir disso o Vyron calcula quanto você pode gastar até o fim do mês.</Text>
          <Text variant="caption" tone="muted">
            É só registro: o Vyron não acessa banco nem movimenta dinheiro.
          </Text>
          <Button label="Cadastrar contas e cartões" icon={Plus} onPress={() => router.push('/contas')} />
        </Card>
      </Screen>
    );
  }

  const savingsIds = new Set(accounts.data!.filter((a) => a.kind === 'savings').map((a) => a.id));
  const ov = financeOverview({
    today,
    balancesCents: balances.data!.filter((b) => !savingsIds.has(b.account_id)).map((b) => b.balance_cents),
    cards: cards.data!.map((c) => ({ id: c.id, closingDay: c.closing_day, dueDay: c.due_day })),
    statements: statements.data!,
    openBills: bills.data!,
    transactions: tx.data!,
    categories: categories.data!,
    budgets: budgets.data!,
    goals: goals.data!,
    recurring: recurring.data!,
  });
  const earlyMonth = today.day < 7 && ov.parts.lastMonthVariableDailyCents === null;
  const catName = new Map(categories.data!.map((c) => [c.id, c.name]));
  const available = splitMoney(formatBRL(ov.availableCents));
  const todayIso = civilToIso(today);
  const in7 = civilToIso(addDays(today, 7));
  const upcoming = [
    ...bills.data!.filter((b) => b.due_date <= in7).map((b) => ({ key: b.id, label: b.description, date: b.due_date, cents: b.amount_cents, income: b.kind === 'receivable' })),
    ...cards.data!.flatMap((c) =>
      statements.data!
        .filter((s) => s.card_id === c.id && s.open_cents > 0)
        .map((s) => {
          const due = statementByKey({ closingDay: c.closing_day, dueDay: c.due_day }, s.statement_key).due;
          return { key: `${c.id}${s.statement_key}`, label: `Fatura ${c.name}`, date: civilToIso(due), cents: s.open_cents, income: false };
        })
        .filter((s) => s.date <= in7),
    ),
  ].sort((a, b) => a.date.localeCompare(b.date));
  const recent = tx.data!.filter((t) => t.date <= civilToIso(today)).slice(0, 6);

  return (
    <Screen
      title="Finanças"
      right={
        <Pressable accessibilityRole="button" accessibilityLabel="Novo lançamento" onPress={() => router.push('/lancamento')} style={styles.add}>
          <Plus color={colors.text} size={20} />
        </Pressable>
      }
    >
      <Card highlight>
        <Text variant="overline" tone="muted">
          Disponível para gastar até o fim do mês
        </Text>
        <BigNumber main={available.main} fraction={available.fraction} size="display" />
        <Text tone={ov.projectedEndCents < 0 ? 'danger' : 'muted'}>
          {ov.remainingDays > 0
            ? `Se continuar no ritmo atual, termina o mês com ${formatBRL(ov.projectedEndCents)}.`
            : `Último dia do mês.`}
        </Text>
        {earlyMonth ? (
          <Text variant="caption" tone="faint">
            Início do mês e sem histórico do mês passado: a previsão ainda oscila muito e fica confiável depois da primeira semana.
          </Text>
        ) : null}
        {ov.availableCents > 0 ? (
          <Text variant="caption" tone="faint">
            ≈ {formatBRL(ov.perDayCents)} por dia nos {ov.remainingDays + 1} dias que faltam
          </Text>
        ) : null}
        <Pressable accessibilityRole="button" onPress={() => setShowParts((v) => !v)} hitSlop={8}>
          <Text variant="label" tone="accent">
            {showParts ? 'Esconder cálculo' : 'Ver como foi calculado'}
          </Text>
        </Pressable>
        {showParts ? (
          <View style={{ gap: 4 }}>
            <Line label="Saldo nas contas (sem poupança)" cents={ov.parts.accountsBalanceCents} />
            <Line label="Contas a pagar e recorrências até o fim do mês" cents={-ov.parts.payablesCents} />
            <Line label="Faturas em aberto (até a atual)" cents={-ov.parts.cardDueCents} />
            <Line label="A receber e recorrências até o fim do mês" cents={ov.parts.receivablesCents} />
            <Line label="Aporte planejado em metas" cents={-ov.parts.goalsContributionCents} />
            <View style={styles.divider} />
            <Line label="Disponível" cents={ov.availableCents} />
            <Line label={`Gasto do dia a dia previsto (${ov.remainingDays} dias, no ritmo atual)`} cents={-ov.projectedSpendCents} />
            <Line label="Fim do mês" cents={ov.projectedEndCents} />
            <Text variant="caption" tone="faint">
              Ritmo = despesas avulsas do mês ÷ dias passados. Contas fixas, recorrências e parcelas seguintes não entram no ritmo.
            </Text>
          </View>
        ) : null}
      </Card>

      {upcoming.length ? (
        <Card
          title="Próximos vencimentos"
          right={
            <Pressable accessibilityRole="button" onPress={() => router.push('/vencimentos')} hitSlop={8}>
              <Text variant="label" tone="accent">
                Ver tudo
              </Text>
            </Pressable>
          }
        >
          {upcoming.map((u) => (
            <View key={u.key} style={styles.between}>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1}>{u.label}</Text>
                <Text variant="caption" tone={u.date < todayIso ? 'danger' : u.date === todayIso ? 'accent' : 'faint'}>
                  {u.date < todayIso ? 'venceu' : u.date === todayIso ? 'vence hoje' : 'vence'} {u.date.slice(8, 10)}/{u.date.slice(5, 7)}
                </Text>
              </View>
              <Text tone={u.income ? 'success' : 'default'}>{formatBRL(u.cents)}</Text>
            </View>
          ))}
        </Card>
      ) : null}

      <Card
        title="Limites por categoria"
        right={
          <Pressable accessibilityRole="button" onPress={() => router.push('/orcamentos')} hitSlop={8}>
            <Text variant="label" tone="accent">
              {ov.budgets.length ? 'Editar' : 'Definir'}
            </Text>
          </Pressable>
        }
      >
        {ov.budgets.length === 0 ? <Text tone="muted">Defina um limite mensal para as categorias que quer controlar (ex.: Alimentação, Lazer).</Text> : null}
        {ov.budgets.map((b) => {
          const ratio = Math.min(1, b.spentCents / b.limitCents);
          const color = b.level === 'over' ? colors.danger : b.level === 'warn' ? colors.warning : colors.accent;
          return (
            <View key={b.categoryId} style={{ gap: 6 }}>
              <View style={styles.between}>
                <Text variant="label">{catName.get(b.categoryId) ?? 'Categoria'}</Text>
                <Text variant="caption" tone="muted">
                  {formatBRL(b.spentCents)} de {formatBRL(b.limitCents)}
                </Text>
              </View>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${ratio * 100}%`, backgroundColor: color }]} />
              </View>
              <Text variant="caption" tone={b.remainingCents < 0 ? 'danger' : b.level === 'warn' ? 'default' : 'faint'}>
                {b.remainingCents >= 0 ? `Sobra ${formatBRL(b.remainingCents)}` : `Passou ${formatBRL(-b.remainingCents)}`}
                {b.remainingCents >= 0 && b.overflowDay && !earlyMonth ? ` · no ritmo atual, estoura dia ${b.overflowDay}` : ''}
              </Text>
            </View>
          );
        })}
      </Card>

      <Card
        title="Contas"
        right={
          <Pressable accessibilityRole="button" onPress={() => router.push('/contas')} hitSlop={8}>
            <Text variant="label" tone="accent">
              Gerenciar
            </Text>
          </Pressable>
        }
      >
        {balances.data!.map((b) => (
          <View key={b.account_id} style={styles.between}>
            <View style={styles.rowIcon}>
              {savingsIds.has(b.account_id) ? <PiggyBank color={colors.petrolLight} size={16} /> : <Landmark color={colors.petrolLight} size={16} />}
              <View>
                <Text>{b.name}</Text>
                {savingsIds.has(b.account_id) ? (
                  <Text variant="caption" tone="faint">
                    poupança · fora do disponível
                  </Text>
                ) : null}
              </View>
            </View>
            <Text tone={b.balance_cents < 0 ? 'danger' : 'default'}>{formatBRL(b.balance_cents)}</Text>
          </View>
        ))}
        {cards.data!.map((c) => {
          const key = statementFor({ closingDay: c.closing_day, dueDay: c.due_day }, today).key;
          const open = statements.data!.find((s) => s.card_id === c.id && s.statement_key === key)?.open_cents ?? 0;
          return (
            <Pressable key={c.id} accessibilityRole="button" onPress={() => router.push(`/cartao/${c.id}`)} style={styles.between}>
              <View style={styles.rowIcon}>
                <CreditCard color={colors.petrolLight} size={16} />
                <View>
                  <Text>{c.name}</Text>
                  <Text variant="caption" tone="faint">
                    fatura atual · vence {String(c.due_day).padStart(2, '0')}/{key.slice(5)}
                  </Text>
                </View>
              </View>
              <View style={styles.rowIcon}>
                <Text>{formatBRL(Math.max(0, open))}</Text>
                <ChevronRight color={colors.textFaint} size={16} />
              </View>
            </Pressable>
          );
        })}
      </Card>

      <Card
        title="Últimos lançamentos"
        right={
          <Pressable accessibilityRole="button" onPress={() => router.push('/lancamentos')} hitSlop={8}>
            <Text variant="label" tone="accent">
              Ver todos
            </Text>
          </Pressable>
        }
      >
        {recent.length === 0 ? <Text tone="muted">Nenhum lançamento ainda.</Text> : null}
        {recent.map((t) => (
          <TransactionRow key={t.id} tx={t} categoryName={t.category_id ? catName.get(t.category_id) : undefined} />
        ))}
      </Card>

      <View style={styles.actions}>
        <Button label="Novo lançamento" icon={Plus} onPress={() => router.push('/lancamento')} />
        <View style={styles.grid}>
          {NAV.map((n) => (
            <Pressable key={n.href} accessibilityRole="button" onPress={() => router.push(n.href)} style={styles.tile}>
              <n.icon color={colors.petrolLight} size={20} />
              <Text variant="caption">{n.label}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </Screen>
  );
}

const NAV = [
  { href: '/lancamentos', label: 'Lançamentos', icon: ListOrdered },
  { href: '/vencimentos', label: 'Contas a pagar', icon: CalendarClock },
  { href: '/recorrencias', label: 'Recorrências', icon: Repeat },
  { href: '/orcamentos', label: 'Limites', icon: Target },
  { href: '/metas', label: 'Metas', icon: PiggyBank },
  { href: '/importar', label: 'Importar extrato', icon: FileUp },
  { href: '/relatorios', label: 'Relatórios', icon: BarChart3 },
  { href: '/contas', label: 'Contas e cartões', icon: Landmark },
] as const;

function Line({ label, cents }: { label: string; cents: number }) {
  return (
    <View style={styles.between}>
      <Text variant="caption" tone="muted" style={{ flex: 1 }}>
        {label}
      </Text>
      <Text variant="caption" tone={cents < 0 ? 'default' : 'success'}>
        {cents < 0 ? `− ${formatBRL(-cents)}` : formatBRL(cents)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  add: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.petrol, alignItems: 'center', justifyContent: 'center' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  rowIcon: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  track: { height: 6, borderRadius: radius.pill, backgroundColor: colors.surface3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: radius.pill },
  actions: { gap: space.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tile: {
    width: '48%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface1,
    borderWidth: 1,
    borderColor: colors.border,
  },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: 4 },
});
