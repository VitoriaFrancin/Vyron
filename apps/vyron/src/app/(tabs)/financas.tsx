import { addDays, civilToIso, daysInMonth, formatBRL, statementByKey, statementFor } from '@vyron/core';
import { router } from 'expo-router';
import { BarChart3, ShoppingCart, CalendarClock, CalendarRange, LayoutGrid, type LucideIcon, CreditCard, FileUp, Landmark, ListOrdered, PiggyBank, Plus, Repeat, Target, Layers, Tv } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AllocationBar } from '@/features/finance/AllocationBar';
import { InsightsCard } from '@/features/finance/InsightsCard';
import { MonthFlowCard } from '@/features/finance/MonthFlowCard';
import { useMonthOverview } from '@/features/finance/useMonthOverview';
import { TransactionRow } from '@/features/finance/TransactionRow';
import { BigNumber, Button, Card, IconButton, ListRow, Screen, Sheet, SkeletonCard, Text, splitMoney } from '@/ui/components';
import { haptic } from '@/ui/haptics';
import { colors, radius, space } from '@/ui/tokens';

export default function FinancasScreen() {
  const month = useMonthOverview();
  const today = month.today;
  const [showParts, setShowParts] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const { balances, cards, statements, bills, tx, categories } = month.queries;

  if (month.loading) {
    return (
      <Screen title="Finanças">
        <SkeletonCard lines={4} />
        <SkeletonCard />
      </Screen>
    );
  }
  if (month.error || !month.data) {
    return (
      <Screen title="Finanças">
        <Card>
          <Text tone="danger">Não foi possível carregar suas finanças. Verifique a conexão.</Text>
          <Button label="Tentar de novo" variant="secondary" onPress={month.refetch} />
        </Card>
      </Screen>
    );
  }

  if (!month.data.hasSetup) {
    return (
      <Screen title="Finanças">
        <Card title="Comece por aqui">
          <Text>Cadastre suas contas (com o saldo de hoje) e seus cartões. A partir disso o Vyron calcula quanto sobra até o fim do mês.</Text>
          <Text variant="caption" tone="muted">
            É só registro: o Vyron não acessa banco nem movimenta dinheiro.
          </Text>
          <Button label="Cadastrar contas e cartões" icon={Plus} onPress={() => router.push('/contas')} />
        </Card>
      </Screen>
    );
  }

  const { ov, allocation, annualProvision, savingsIds, livrePerDayCents } = month.data;
  const earlyMonth = today.day < 7 && ov.parts.lastMonthVariableDailyCents === null;
  const catName = new Map(categories.data!.map((c) => [c.id, c.name]));
  const livre = splitMoney(formatBRL(allocation.livreCents));
  const lastDay = daysInMonth(today.year, today.month);
  const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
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
  const recent = tx.data!.filter((t) => t.date <= civilToIso(today)).slice(0, 5);

  return (
    <Screen
      title="Finanças"
      right={
        <IconButton icon={Plus} label="Novo lançamento" onPress={() => router.push('/lancamento')} variant="primary" />
      }
    >
      <Card highlight>
        <Text variant="overline" tone="muted">
          Livre para gastar até {lastDay} de {MONTHS[today.month - 1]}
        </Text>
        <BigNumber main={livre.main} fraction={livre.fraction} size="display" />
        {allocation.totalCents > 0 ? (
          <Text variant="caption" tone="muted">
            Já tem destino: {formatBRL(allocation.committedCents)} de {formatBRL(allocation.totalCents)} · {Math.round((allocation.committedCents / allocation.totalCents) * 100)}%
          </Text>
        ) : null}
        <AllocationBar slices={allocation.slices} totalCents={allocation.totalCents} showValues={showParts} />
        {allocation.livreCents < 0 ? (
          <Text variant="caption" tone="danger">
            O que já tem destino passa do dinheiro do mês em {formatBRL(-allocation.livreCents)}.
          </Text>
        ) : livrePerDayCents > 0 ? (
          <Text variant="caption" tone="faint">
            ≈ {formatBRL(livrePerDayCents)} por dia até o fim do mês
          </Text>
        ) : null}
        {earlyMonth ? (
          <Text variant="caption" tone="faint">
            Início do mês e sem histórico do mês passado: a previsão do dia a dia ainda oscila e fica confiável depois da primeira semana.
          </Text>
        ) : null}
        <Pressable accessibilityRole="button" onPress={() => setShowParts((v) => !v)} hitSlop={8}>
          <Text variant="label" tone="accent">
            {showParts ? 'Esconder detalhes' : 'Ver detalhes'}
          </Text>
        </Pressable>
        {showParts ? (
          <View style={{ gap: 4 }}>
            <Line label="Saldo nas contas (sem poupança)" cents={ov.parts.accountsBalanceCents} />
            <Line label="A receber e recorrências até o fim do mês" cents={ov.parts.receivablesCents} />
            <View style={styles.divider} />
            <Line label="Contas a pagar e recorrências" cents={-ov.parts.payablesCents} />
            <Line label="Faturas em aberto (até a atual)" cents={-ov.parts.cardDueCents} />
            <Line label="Contas anuais (guardar este mês)" cents={-annualProvision} />
            <Line label="Aporte planejado em objetivos" cents={-ov.parts.goalsContributionCents} />
            <Line label={`Dia a dia previsto (${ov.remainingDays} dias, no ritmo atual)`} cents={-ov.projectedSpendCents} />
            <View style={styles.divider} />
            <Line label="Livre" cents={allocation.livreCents} />
            <Text variant="caption" tone="faint">
              Ritmo = despesas avulsas do mês ÷ dias passados. Contas fixas, recorrências e parcelas seguintes não entram no ritmo.
            </Text>
          </View>
        ) : null}
      </Card>

      <View style={styles.shortcuts}>
        {SHORTCUTS.map((n) => (
          <Shortcut key={n.href} icon={n.icon} label={n.label} onPress={() => router.push(n.href)} />
        ))}
        <Shortcut icon={LayoutGrid} label="Mais" onPress={() => setShowMore(true)} />
      </View>

      <InsightsCard insights={month.data.insights} recurring={month.data.recurring} transactions={tx.data!} onIgnoreRecurring={month.data.ignoreRecurring} />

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

      <MonthFlowCard
        transactions={tx.data!.filter((t) => t.date <= civilToIso(today))}
        categories={categories.data!}
        month={civilToIso(today).slice(0, 7)}
        monthLabel={MONTHS[today.month - 1]![0]!.toUpperCase() + MONTHS[today.month - 1]!.slice(1)}
      />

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
          <ListRow
            key={b.account_id}
            icon={savingsIds.has(b.account_id) ? PiggyBank : Landmark}
            title={b.name}
            titleLines={2}
            subtitle={savingsIds.has(b.account_id) ? 'poupança · fora do Livre' : 'conta'}
            value={formatBRL(b.balance_cents)}
            valueTone={b.balance_cents < 0 ? 'danger' : 'default'}
          />
        ))}
        {cards.data!.map((c) => {
          const key = statementFor({ closingDay: c.closing_day, dueDay: c.due_day }, today).key;
          const open = statements.data!.find((s) => s.card_id === c.id && s.statement_key === key)?.open_cents ?? 0;
          return (
            <ListRow
              key={c.id}
              icon={CreditCard}
              title={c.name}
              titleLines={2}
              subtitle={`fatura atual · vence ${String(c.due_day).padStart(2, '0')}/${key.slice(5)}`}
              value={formatBRL(Math.max(0, open))}
              chevron
              onPress={() => router.push(`/cartao/${c.id}`)}
            />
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

      <Sheet visible={showMore} title="Finanças" onClose={() => setShowMore(false)}>
        {MORE.map((n) => (
          <ListRow
            key={n.href}
            icon={n.icon}
            title={n.label}
            subtitle={n.hint}
            chevron
            onPress={() => {
              setShowMore(false);
              router.push(n.href);
            }}
          />
        ))}
      </Sheet>
    </Screen>
  );
}

const SHORTCUTS = [
  { href: '/lancamentos', label: 'Extrato', icon: ListOrdered },
  { href: '/vencimentos', label: 'A pagar', icon: CalendarClock },
  { href: '/posso-comprar', label: 'Posso comprar?', icon: ShoppingCart },
] as const;

const MORE = [
  { href: '/relatorios', label: 'Relatórios', hint: 'Mês a mês, categorias, patrimônio, previsão', icon: BarChart3 },
  { href: '/contas', label: 'Contas e cartões', hint: 'Saldos, cartões e faturas', icon: Landmark },
  { href: '/parcelamentos', label: 'Parcelamentos', hint: 'Em qual parcela está e quando acaba', icon: Layers },
  { href: '/assinaturas', label: 'Assinaturas', hint: 'Quanto custam por mês e por ano', icon: Tv },
  { href: '/recorrencias', label: 'Recorrências', hint: 'Salário, assinaturas, débitos', icon: Repeat },
  { href: '/contas-anuais', label: 'Contas anuais', hint: 'IPVA, IPTU, seguro…', icon: CalendarRange },
  { href: '/orcamentos', label: 'Limites por categoria', hint: 'Quanto gastar em cada uma', icon: Target },
  { href: '/metas', label: 'Metas', hint: 'Objetivos e aportes', icon: PiggyBank },
  { href: '/importar', label: 'Importar extrato', hint: 'OFX ou CSV do banco', icon: FileUp },
] as const;

function Shortcut({ icon: Icon, label, onPress }: { icon: LucideIcon; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={({ pressed }) => [styles.shortcut, pressed && { opacity: 0.7 }]}
    >
      <View style={styles.shortcutIcon}>
        <Icon color={colors.petrolLight} size={20} />
      </View>
      <Text variant="caption" numberOfLines={2} style={{ textAlign: "center" }}>
        {label}
      </Text>
    </Pressable>
  );
}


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
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  rowIcon: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexShrink: 1 },
  track: { height: 6, borderRadius: radius.pill, backgroundColor: colors.surface3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: radius.pill },
  shortcuts: { flexDirection: 'row', justifyContent: 'space-between', gap: space.sm },
  shortcut: { flex: 1, alignItems: 'center', gap: 6, paddingVertical: space.xs },
  shortcutIcon: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.surface1, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: 4 },
});
