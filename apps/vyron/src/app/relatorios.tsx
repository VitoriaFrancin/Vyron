import { addDays, civilToIso, forecastBalance, formatBRL, incomeVsExpense, lastMonths, netWorthByMonth, spendingByCategory, today as todayIn } from '@vyron/core';
import { router } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useAccounts, useBalances, useCards, useCategories, useOpenBills, useRecurring, useStatements, useTransactions } from '@/features/finance/api';
import { useProfile } from '@/features/profile/useProfile';
import { Button, Card, Chip, Screen, Text } from '@/ui/components';
import { colors, radius, space } from '@/ui/tokens';

const MONTH_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const label = (ym: string) => MONTH_SHORT[Number(ym.slice(5)) - 1]!;
const compact = (cents: number) => {
  const v = Math.abs(cents) / 100;
  const s = v >= 1000 ? `${(v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}k` : v.toLocaleString('pt-BR', { maximumFractionDigits: 0 });
  return `${cents < 0 ? '−' : ''}R$ ${s}`;
};

export default function RelatoriosScreen() {
  const tz = useProfile().data?.timezone ?? 'America/Sao_Paulo';
  const today = todayIn(tz);
  const months = lastMonths(today, 6);
  const from = `${months[0]}-01`;
  const todayIso = civilToIso(today);
  const tx = useTransactions(from, todayIso);
  const categories = useCategories();
  const accounts = useAccounts();
  const balances = useBalances();
  const cards = useCards();
  const statements = useStatements();
  const bills = useOpenBills();
  const recurring = useRecurring();
  const [catMonth, setCatMonth] = useState(months.at(-1)!);

  const all = [tx, categories, accounts, balances, cards, statements, bills, recurring];
  if (all.some((q) => q.isPending)) {
    return (
      <Screen title="Relatórios">
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }
  if (all.some((q) => q.isError)) {
    return (
      <Screen title="Relatórios">
        <Text tone="danger">Não foi possível carregar.</Text>
        <Button label="Voltar" variant="secondary" icon={ArrowLeft} onPress={() => router.back()} />
      </Screen>
    );
  }

  const txs = tx.data!;
  const flows = incomeVsExpense(txs, months);
  const maxFlow = Math.max(1, ...flows.flatMap((f) => [f.income, f.expense]));
  const byCat = spendingByCategory(txs, categories.data!, catMonth);
  const catName = new Map(categories.data!.map((c) => [c.id, c.name]));
  const openingTotal = accounts.data!.reduce((s, a) => s + a.opening_balance_cents, 0);
  const worth = netWorthByMonth(txs, openingTotal, months);
  // Antes do 1º mês da série podem existir lançamentos antigos: ancora o último ponto no valor real de hoje.
  const realNow =
    balances.data!.reduce((s, b) => s + b.balance_cents, 0) - statements.data!.reduce((s, st) => s + Math.max(0, st.open_cents), 0);
  const drift = realNow - (worth.at(-1)?.cents ?? 0);
  const worthAdj = worth.map((w) => ({ ...w, cents: w.cents + drift }));
  const wMin = Math.min(...worthAdj.map((w) => w.cents));
  const wMax = Math.max(...worthAdj.map((w) => w.cents));

  const savingsIds = new Set(accounts.data!.filter((a) => a.kind === 'savings').map((a) => a.id));
  const forecast = forecastBalance({
    today,
    startBalanceCents: balances.data!.filter((b) => !savingsIds.has(b.account_id)).reduce((s, b) => s + b.balance_cents, 0),
    openBills: bills.data!,
    recurring: recurring.data!,
    cards: cards.data!.map((c) => ({ id: c.id, closingDay: c.closing_day, dueDay: c.due_day })),
    statements: statements.data!,
    recentTx: txs.filter((t) => t.date > civilToIso(addDays(today, -31))),
  });
  const fMin = Math.min(0, ...forecast.points.map((p) => p.cents));
  const fMax = Math.max(1, ...forecast.points.map((p) => p.cents));

  return (
    <Screen title="Relatórios">
      <Card title="Receitas × despesas (6 meses)">
        <View style={styles.chart}>
          {flows.map((f) => (
            <View key={f.month} style={styles.col} accessible accessibilityLabel={`${label(f.month)}: receitas ${formatBRL(f.income)}, despesas ${formatBRL(f.expense)}`}>
              <View style={styles.pair}>
                <View style={[styles.bar, { height: `${(f.income / maxFlow) * 100}%`, backgroundColor: colors.success }]} />
                <View style={[styles.bar, { height: `${(f.expense / maxFlow) * 100}%`, backgroundColor: colors.petrolLight }]} />
              </View>
              <Text variant="caption" tone="faint">
                {label(f.month)}
              </Text>
            </View>
          ))}
        </View>
        <View style={styles.legend}>
          <Dot color={colors.success} text="Receitas" />
          <Dot color={colors.petrolLight} text="Despesas" />
        </View>
        {flows
          .slice()
          .reverse()
          .slice(0, 3)
          .map((f) => (
            <View key={f.month} style={styles.between}>
              <Text variant="caption" tone="muted">
                {label(f.month)}/{f.month.slice(2, 4)}
              </Text>
              <Text variant="caption" tone={f.income === 0 && f.expense === 0 ? 'faint' : f.net < 0 ? 'danger' : 'success'}>
                {f.income === 0 && f.expense === 0 ? 'sem lançamentos' : `${f.net < 0 ? 'gastou mais que recebeu: ' : 'sobrou '}${formatBRL(Math.abs(f.net))}`}
              </Text>
            </View>
          ))}
      </Card>

      <Card title="Gastos por categoria">
        <View style={styles.chips}>
          {months.slice(-3).map((m) => (
            <Chip key={m} label={`${label(m)}/${m.slice(2, 4)}`} selected={catMonth === m} onPress={() => setCatMonth(m)} />
          ))}
        </View>
        {byCat.length === 0 ? <Text tone="muted">Sem despesas neste mês.</Text> : null}
        {byCat.map((c) => (
          <View key={c.categoryId ?? 'none'} style={{ gap: 4 }}>
            <View style={styles.between}>
              <Text variant="label">{c.categoryId ? (catName.get(c.categoryId) ?? 'Categoria') : 'Sem categoria'}</Text>
              <Text variant="caption" tone="muted">
                {formatBRL(c.cents)} · {Math.round(c.share * 100)}%
              </Text>
            </View>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${c.share * 100}%` }]} />
            </View>
          </View>
        ))}
      </Card>

      <Card title="Patrimônio (contas − cartão)">
        <View style={styles.chart}>
          {worthAdj.map((w) => {
            const h = wMax === wMin ? 60 : 15 + ((w.cents - wMin) / (wMax - wMin)) * 85;
            return (
              <View key={w.month} style={styles.col} accessible accessibilityLabel={`${label(w.month)}: ${formatBRL(w.cents)}`}>
                <Text variant="caption" tone="faint" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 9 }}>
                  {compact(w.cents)}
                </Text>
                <View style={styles.barArea}>
                  <View style={[styles.bar, { width: 18, height: `${h}%`, backgroundColor: w.cents < 0 ? colors.danger : colors.accent }]} />
                </View>
                <Text variant="caption" tone="faint">
                  {label(w.month)}
                </Text>
              </View>
            );
          })}
        </View>
        <Text variant="caption" tone="faint">
          Inclui poupança. Saldos iniciais contam desde o primeiro mês.
        </Text>
      </Card>

      <Card title="Previsão dos próximos 30 dias">
        <View style={styles.line}>
          {forecast.points.map((p) => {
            const zero = ((0 - fMin) / (fMax - fMin)) * 100;
            const v = ((p.cents - fMin) / (fMax - fMin)) * 100;
            return (
              <View key={p.date} style={styles.lineCol}>
                <View
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    bottom: `${Math.min(zero, v)}%`,
                    height: `${Math.max(1, Math.abs(v - zero))}%`,
                    backgroundColor: p.cents < 0 ? colors.danger : colors.petrolLight,
                    borderRadius: 2,
                  }}
                />
              </View>
            );
          })}
        </View>
        <View style={styles.between}>
          <Text variant="caption" tone="faint">
            hoje
          </Text>
          <Text variant="caption" tone="faint">
            +30 dias
          </Text>
        </View>
        <View style={styles.between}>
          <Text tone="muted">Em 30 dias</Text>
          <Text tone={forecast.endCents < 0 ? 'danger' : 'default'}>{formatBRL(forecast.endCents)}</Text>
        </View>
        <View style={styles.between}>
          <Text tone="muted">Menor saldo</Text>
          <Text tone={forecast.min.cents < 0 ? 'danger' : 'default'}>
            {formatBRL(forecast.min.cents)} em {forecast.min.date.slice(8, 10)}/{forecast.min.date.slice(5, 7)}
          </Text>
        </View>
        <Text variant="caption" tone="faint">
          Sem poupança. Considera contas a pagar/receber, recorrências, faturas em aberto e gasto avulso médio de {formatBRL(forecast.paceCents)}/dia (últimos 30
          dias).
        </Text>
      </Card>

      <Button label="Voltar" variant="secondary" icon={ArrowLeft} onPress={() => (router.canGoBack() ? router.back() : router.replace('/financas'))} />
    </Screen>
  );
}

function Dot({ color, text }: { color: string; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
      <Text variant="caption" tone="muted">
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 160, gap: space.sm },
  col: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 4, height: '100%' },
  pair: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 3, width: '100%', justifyContent: 'center' },
  bar: { width: 10, borderRadius: 3, minHeight: 2 },
  barArea: { flex: 1, width: '100%', alignItems: 'center', justifyContent: 'flex-end' },
  legend: { flexDirection: 'row', gap: space.lg },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  track: { height: 6, borderRadius: radius.pill, backgroundColor: colors.surface3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: radius.pill, backgroundColor: colors.accent },
  line: { flexDirection: 'row', height: 120, gap: 1 },
  lineCol: { flex: 1, height: '100%', position: 'relative' },
});
