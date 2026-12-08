// Respostas visuais do Vyron para comandos resolvidos no aparelho (sem IA): dados reais, calculados aqui.
import {
  addDays,
  civilToIso,
  daysInMonth,
  dayRange,
  doseSlots,
  financeOverview,
  formatBRL,
  fromLocal,
  isDone,
  isScheduled,
  matchSource,
  statementByKey,
  statementFor,
  templatesFor,
  today as todayIn,
  toLocal,
} from '@vyron/core';
import { router } from 'expo-router';
import { Check, CircleCheck, CreditCard, Droplet, Landmark, Undo2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  useAccounts,
  useBalances,
  useBudgets,
  useCards,
  useCategories,
  useCreateTransaction,
  useGoalsThisMonth,
  useOpenBills,
  useRecurring,
  useStatements,
  useTransactions,
} from '@/features/finance/api';
import { useSessions, useTemplates } from '@/features/fitness/api';
import { useHabitLogs, useHabits } from '@/features/habits/api';
import { useHealthConsent, useMedications } from '@/features/health/api';
import { useAddWater, useDeleteWater, useNutritionSettings, useWater } from '@/features/nutrition/api';
import { useTasks } from '@/features/planner/api';
import { useOccurrences } from '@/features/planner/events';
import { useProfile } from '@/features/profile/useProfile';
import { BigNumber, Button, Chip, ProgressBar, SkeletonCard, splitMoney, Text, useToast } from '@/ui/components';
import { colors, radius, space } from '@/ui/tokens';

/** Moldura comum das respostas do Vyron. */
export function ResultCard({ title, children, footer }: { title: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <View style={styles.card}>
      <Text variant="overline" tone="accent">
        {title}
      </Text>
      {children}
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </View>
  );
}

const useTz = () => useProfile().data?.timezone ?? 'America/Sao_Paulo';
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

// --- Resumo financeiro ---------------------------------------------------------------------------

export function FinanceSummaryCard() {
  const tz = useTz();
  const today = todayIn(tz);
  const monthStart = civilToIso({ ...today, day: 1 });
  const monthEnd = civilToIso({ ...today, day: daysInMonth(today.year, today.month) });
  const lastMonthStart = civilToIso({ ...addDays({ ...today, day: 1 }, -1), day: 1 });
  const accounts = useAccounts();
  const balances = useBalances();
  const cards = useCards();
  const statements = useStatements();
  const bills = useOpenBills();
  const tx = useTransactions(lastMonthStart, monthEnd);
  const categories = useCategories();
  const budgets = useBudgets();
  const goals = useGoalsThisMonth(monthStart, monthEnd);
  const recurring = useRecurring();
  const all = [accounts, balances, cards, statements, bills, tx, categories, budgets, goals, recurring];

  if (all.some((q) => q.isPending)) return <SkeletonCard lines={4} />;
  if (all.some((q) => q.isError)) return <ErrorLine text="Não consegui carregar suas finanças agora." />;
  if (!balances.data!.length && !cards.data!.length) {
    return (
      <ResultCard title="Resumo financeiro" footer={<Button label="Cadastrar contas" compact onPress={() => router.push('/contas')} />}>
        <Text tone="muted">Ainda não há contas nem cartões cadastrados.</Text>
      </ResultCard>
    );
  }

  const savings = new Set(accounts.data!.filter((a) => a.kind === 'savings').map((a) => a.id));
  const ov = financeOverview({
    today,
    balancesCents: balances.data!.filter((b) => !savings.has(b.account_id)).map((b) => b.balance_cents),
    cards: cards.data!.map((c) => ({ id: c.id, closingDay: c.closing_day, dueDay: c.due_day })),
    statements: statements.data!,
    openBills: bills.data!,
    transactions: tx.data!,
    categories: categories.data!,
    budgets: budgets.data!,
    goals: goals.data!,
    recurring: recurring.data!,
  });
  const catName = new Map(categories.data!.map((c) => [c.id, c.name]));
  const available = splitMoney(formatBRL(ov.availableCents));
  const in10 = civilToIso(addDays(today, 10));
  const dues = [
    ...bills.data!.filter((b) => b.kind === 'payable' && b.due_date <= in10).map((b) => ({ label: b.description, date: b.due_date, cents: b.amount_cents })),
    ...cards.data!.flatMap((c) =>
      statements
        .data!.filter((s) => s.card_id === c.id && s.open_cents > 0 && s.statement_key <= statementFor({ closingDay: c.closing_day, dueDay: c.due_day }, addDays(today, 40)).key)
        .map((s) => ({ label: c.name, date: civilToIso(statementByKey({ closingDay: c.closing_day, dueDay: c.due_day }, s.statement_key).due), cents: s.open_cents }))
        .filter((d) => d.date <= in10),
    ),
  ]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 3);

  return (
    <ResultCard title="Resumo financeiro" footer={<Button label="Abrir Finanças" variant="secondary" compact onPress={() => router.navigate('/financas')} />}>
      <View style={{ gap: 2 }}>
        <Text variant="caption" tone="muted">
          Disponível até o fim do mês
        </Text>
        <BigNumber main={available.main} fraction={available.fraction} size="title" />
        <Text variant="caption" tone={ov.projectedEndCents < 0 ? 'danger' : 'muted'}>
          No ritmo atual, termina o mês com {formatBRL(ov.projectedEndCents)}
        </Text>
      </View>
      {ov.budgets.slice(0, 3).map((b) => (
        <View key={b.categoryId} style={{ gap: 4 }}>
          <View style={styles.between}>
            <Text variant="label">{catName.get(b.categoryId) ?? 'Categoria'}</Text>
            <Text variant="caption" tone={b.remainingCents < 0 ? 'danger' : 'muted'}>
              {b.remainingCents >= 0 ? `sobra ${formatBRL(b.remainingCents)}` : `passou ${formatBRL(-b.remainingCents)}`}
            </Text>
          </View>
          <ProgressBar value={b.spentCents / b.limitCents} color={b.level === 'over' ? colors.danger : b.level === 'warn' ? colors.warning : colors.petrolLight} />
        </View>
      ))}
      {dues.length ? (
        <View style={{ gap: 6 }}>
          <Text variant="caption" tone="muted">
            Vence nos próximos 10 dias
          </Text>
          {dues.map((d) => (
            <View key={`${d.label}${d.date}`} style={styles.between}>
              <Text variant="label" numberOfLines={1} style={{ flex: 1 }}>
                {d.label}
              </Text>
              <Text variant="caption" tone="muted">
                {ddmm(d.date)} · {formatBRL(d.cents)}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </ResultCard>
  );
}

// --- Meu dia -------------------------------------------------------------------------------------

export function DaySummaryCard({ when }: { when: 'today' | 'tomorrow' }) {
  const tz = useTz();
  const day = addDays(todayIn(tz), when === 'today' ? 0 : 1);
  const iso = civilToIso(day);
  const tasks = useTasks();
  const occ = useOccurrences(dayRange(day, tz));
  const habits = useHabits();
  const logs = useHabitLogs(iso, iso);
  const consent = useHealthConsent();
  const meds = useMedications();
  const templates = useTemplates();
  const sessions = useSessions(iso);
  if ([tasks, occ, habits, logs, templates, sessions].some((q) => q.isPending)) return <SkeletonCard lines={4} />;
  if ([tasks, occ, habits, logs].some((q) => q.isError)) return <ErrorLine text="Não consegui carregar sua agenda agora." />;

  const dayTasks = (tasks.data ?? []).filter((t) => !t.parent_task_id && (t.status === 'todo' || t.status === 'doing') && (t.due_date === iso || (when === 'today' && t.due_date && t.due_date < iso)));
  const events = (occ.data ?? []).slice(0, 5);
  const dueHabits = (habits.data ?? []).filter((h) => isScheduled(h, day));
  const doneHabits = dueHabits.filter((h) => isDone(h, logs.data?.find((l) => l.habit_id === h.id)?.value)).length;
  const dayStart = fromLocal({ ...day, hour: 0, minute: 0, second: 0 }, tz);
  const dayEnd = fromLocal({ ...day, hour: 23, minute: 59, second: 59 }, tz);
  const doses = consent.data ? (meds.data ?? []).reduce((n, m) => n + doseSlots(m, dayStart, dayEnd, tz).length, 0) : 0;
  const workouts = templatesFor(templates.data ?? [], iso).filter((t) => !(sessions.data ?? []).some((s) => s.template_id === t.id && s.finished_at));
  const hhmm = (d: Date) => {
    const l = toLocal(d, tz);
    return `${String(l.hour).padStart(2, '0')}:${String(l.minute).padStart(2, '0')}`;
  };
  const nothing = !dayTasks.length && !events.length && !dueHabits.length && !doses && !workouts.length;

  return (
    <ResultCard title={when === 'today' ? 'Seu dia' : 'Amanhã'} footer={<Button label="Abrir o Dia" variant="secondary" compact onPress={() => router.navigate({ pathname: '/dia', params: { date: iso } })} />}>
      {nothing ? <Text tone="muted">Nada programado. Dia livre.</Text> : null}
      <View style={styles.stats}>
        <Stat n={events.length} label="compromissos" />
        <Stat n={dayTasks.length} label="tarefas" />
        <Stat n={dueHabits.length ? `${doneHabits}/${dueHabits.length}` : 0} label="hábitos" />
        {doses ? <Stat n={doses} label="doses" /> : null}
      </View>
      {events.map((o) => (
        <View key={`${o.event.id}${o.originalStart.toISOString()}`} style={styles.line}>
          <Text variant="label" tone="accent" style={{ width: 48 }}>
            {o.event.all_day ? 'dia' : hhmm(o.start)}
          </Text>
          <Text numberOfLines={1} style={{ flex: 1 }}>
            {o.event.title}
          </Text>
        </View>
      ))}
      {dayTasks.slice(0, 4).map((t) => (
        <View key={t.id} style={styles.line}>
          <Text variant="label" tone={t.due_date && t.due_date < iso ? 'danger' : 'muted'} style={{ width: 48 }}>
            {t.due_time ? t.due_time.slice(0, 5) : t.due_date && t.due_date < iso ? 'atras.' : '—'}
          </Text>
          <Text numberOfLines={1} style={{ flex: 1 }}>
            {t.title}
          </Text>
        </View>
      ))}
      {workouts.map((w) => (
        <Text key={w.id} variant="label" tone="muted">
          Treino: {w.name}
        </Text>
      ))}
    </ResultCard>
  );
}

function Stat({ n, label }: { n: number | string; label: string }) {
  return (
    <View style={styles.stat}>
      <Text variant="title">{n}</Text>
      <Text variant="caption" tone="muted">
        {label}
      </Text>
    </View>
  );
}

// --- Água (executa na hora, com desfazer) --------------------------------------------------------

// Registros já executados nesta sessão (evita gravar duas vezes se o React montar o cartão de novo).
const executed = new Set<string>();

export function WaterCard({ id, ml }: { id: string; ml: number }) {
  const tz = useTz();
  const date = civilToIso(todayIn(tz));
  const add = useAddWater();
  const del = useDeleteWater();
  const water = useWater(date, date);
  const settings = useNutritionSettings();
  const toast = useToast();
  const [state, setState] = useState<{ id: string } | 'undone' | null>(null);
  useEffect(() => {
    if (executed.has(id)) return;
    executed.add(id);
    add.mutate({ date, ml }, { onSuccess: (logId) => setState({ id: logId }), onError: () => toast.error('Não consegui registrar a água.') });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  const total = (water.data ?? []).reduce((s, w) => s + w.ml, 0);
  const goal = settings.data?.water_goal_ml ?? 2000;
  return (
    <ResultCard title="Água">
      {add.isPending ? <Text tone="muted">Registrando {ml} ml…</Text> : null}
      {add.isError ? <Text tone="danger">Não registrei. Tente de novo.</Text> : null}
      {state && state !== 'undone' ? (
        <>
          <View style={styles.line}>
            <Droplet color={colors.accent} size={18} />
            <Text style={{ flex: 1 }}>
              +{ml} ml · hoje {(total / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} de {(goal / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} L
            </Text>
          </View>
          <ProgressBar value={total / goal} />
          <Button label="Desfazer" variant="ghost" compact icon={Undo2} loading={del.isPending} onPress={() => del.mutate(state.id, { onSuccess: () => setState('undone') })} />
        </>
      ) : null}
      {state === 'undone' ? <Text tone="muted">Desfeito. Nada registrado.</Text> : null}
    </ResultCard>
  );
}

// --- Gasto (rascunho; só grava ao confirmar) -----------------------------------------------------

export function ExpenseDraftCard({ amountCents, description, source }: { amountCents: number; description: string; source: string | null }) {
  const tz = useTz();
  const accounts = useAccounts();
  const cards = useCards();
  const categories = useCategories();
  const create = useCreateTransaction();
  const toast = useToast();
  const [pick, setPick] = useState<{ kind: 'account' | 'card'; id: string } | null>(null);
  const [done, setDone] = useState(false);
  if (accounts.isPending || cards.isPending || categories.isPending) return <SkeletonCard lines={2} />;
  if (accounts.isError || cards.isError) return <ErrorLine text="Não consegui carregar contas e cartões." />;

  const sources = [...accounts.data!.map((a) => ({ kind: 'account' as const, id: a.id, name: a.name })), ...cards.data!.map((c) => ({ kind: 'card' as const, id: c.id, name: c.name }))];
  if (!sources.length) {
    return (
      <ResultCard title="Registrar gasto" footer={<Button label="Cadastrar contas" compact onPress={() => router.push('/contas')} />}>
        <Text tone="muted">Cadastre uma conta ou cartão primeiro.</Text>
      </ResultCard>
    );
  }
  const guessed = matchSource(sources, source);
  const chosen = pick ?? (guessed ? { kind: guessed.kind, id: guessed.id } : null);
  const category = matchSource(categories.data!.filter((c) => c.kind === 'expense'), description);
  const card = chosen?.kind === 'card' ? (cards.data!.find((c) => c.id === chosen.id) ?? null) : null;

  function confirm() {
    if (!chosen) return;
    create.mutate(
      {
        input: {
          type: 'expense',
          amount_cents: amountCents,
          description,
          date: civilToIso(todayIn(tz)),
          account_id: chosen.kind === 'account' ? chosen.id : null,
          card_id: card?.id ?? null,
          to_account_id: null,
          category_id: category?.id ?? null,
          installments: 1,
          tags: [],
          notes: null,
        },
        card,
      },
      { onSuccess: () => setDone(true), onError: () => toast.error('Não consegui registrar o gasto.') },
    );
  }

  if (done) {
    return (
      <ResultCard title="Gasto registrado" footer={<Button label="Ver lançamentos" variant="secondary" compact onPress={() => router.push('/lancamentos')} />}>
        <View style={styles.line}>
          <CircleCheck color={colors.success} size={18} />
          <Text style={{ flex: 1 }}>
            {formatBRL(amountCents)} · {description}
            {category ? ` · ${category.name}` : ''}
          </Text>
        </View>
      </ResultCard>
    );
  }
  return (
    <ResultCard
      title="Registrar gasto"
      footer={<Button label="Confirmar" compact icon={Check} disabled={!chosen} loading={create.isPending} onPress={confirm} />}
    >
      <Text variant="title">{formatBRL(amountCents)}</Text>
      <Text tone="muted">
        {description}
        {category ? ` · ${category.name}` : ''} · hoje
      </Text>
      <Text variant="caption" tone="muted">
        Pago com
      </Text>
      <View style={styles.chips}>
        {sources.map((s) => (
          <Chip
            key={s.id}
            label={s.name}
            selected={chosen?.id === s.id}
            onPress={() => setPick({ kind: s.kind, id: s.id })}
          />
        ))}
      </View>
      {!chosen ? (
        <View style={styles.line}>
          {sources[0]!.kind === 'card' ? <CreditCard color={colors.textFaint} size={14} /> : <Landmark color={colors.textFaint} size={14} />}
          <Text variant="caption" tone="faint">
            Escolha a conta ou o cartão para confirmar.
          </Text>
        </View>
      ) : null}
    </ResultCard>
  );
}

export function ErrorLine({ text }: { text: string }) {
  return (
    <View style={[styles.card, { borderColor: 'rgba(242,107,107,0.4)' }]}>
      <Text tone="danger">{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface1, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: space.lg, gap: space.md },
  footer: { flexDirection: 'row', justifyContent: 'flex-end', gap: space.sm },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.md },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  stats: { flexDirection: 'row', gap: space.sm },
  stat: { flex: 1, backgroundColor: colors.surface2, borderRadius: radius.md, padding: space.sm, alignItems: 'center' },
});
