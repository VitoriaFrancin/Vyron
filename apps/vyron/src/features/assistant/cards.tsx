// Respostas visuais do Vyron para comandos resolvidos no aparelho (sem IA): dados reais, calculados aqui.
import {
  addDays,
  civilToIso,
  dayRange,
  doseSlots,
  formatBRL,
  fromLocal,
  isDone,
  isScheduled,
  type ExpenseItem,
  matchSource,
  statementByKey,
  statementFor,
  today as todayIn,
  toLocal,
} from '@vyron/core';
import { router } from 'expo-router';
import { Check, CircleCheck, CreditCard, Droplet, Landmark, Undo2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  useAccounts,
  useCards,
  useCategories,
  useCreateTransaction,
} from '@/features/finance/api';
import { useSessions, useTemplates } from '@/features/fitness/api';
import { useWorkoutPlan } from '@/features/fitness/useWorkoutPlan';
import { useHabitLogs, useHabits } from '@/features/habits/api';
import { useHealthConsent, useMedications } from '@/features/health/api';
import { useAddWater, useDeleteWater, useNutritionSettings, useWater } from '@/features/nutrition/api';
import { useTasks } from '@/features/planner/api';
import { useOccurrences } from '@/features/planner/events';
import { AllocationBar } from '@/features/finance/AllocationBar';
import { CanIBuyPanel } from '@/features/finance/CanIBuy';
import { useMonthOverview } from '@/features/finance/useMonthOverview';
import { haptic } from '@/ui/haptics';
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
  const month = useMonthOverview();
  const { cards, statements, bills, categories } = month.queries;
  if (month.loading) return <SkeletonCard lines={4} />;
  if (month.error || !month.data) return <ErrorLine text="Não consegui carregar suas finanças agora." />;
  if (!month.data.hasSetup) {
    return (
      <ResultCard title="Resumo financeiro" footer={<Button label="Cadastrar contas" compact onPress={() => router.push('/contas')} />}>
        <Text tone="muted">Ainda não há contas nem cartões cadastrados.</Text>
      </ResultCard>
    );
  }
  const { ov, allocation } = month.data;
  const today = month.today;
  const catName = new Map(categories.data!.map((c) => [c.id, c.name]));
  const livre = splitMoney(formatBRL(allocation.livreCents));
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
          Livre até o fim do mês
        </Text>
        <BigNumber main={livre.main} fraction={livre.fraction} size="title" />
        {allocation.totalCents > 0 ? (
          <Text variant="caption" tone="muted">
            Já tem destino {Math.round((allocation.committedCents / allocation.totalCents) * 100)}% de {formatBRL(allocation.totalCents)}
          </Text>
        ) : null}
      </View>
      <AllocationBar slices={allocation.slices} totalCents={allocation.totalCents} />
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
  const workoutPlan = useWorkoutPlan();
  const sessions = useSessions(iso);
  if ([tasks, occ, habits, logs, templates, sessions].some((q) => q.isPending) || !workoutPlan.ready) return <SkeletonCard lines={4} />;
  if ([tasks, occ, habits, logs].some((q) => q.isError)) return <ErrorLine text="Não consegui carregar sua agenda agora." />;

  const dayTasks = (tasks.data ?? []).filter((t) => !t.parent_task_id && (t.status === 'todo' || t.status === 'doing') && (t.due_date === iso || (when === 'today' && t.due_date && t.due_date < iso)));
  const events = (occ.data ?? []).slice(0, 5);
  const dueHabits = (habits.data ?? []).filter((h) => isScheduled(h, day));
  const doneHabits = dueHabits.filter((h) => isDone(h, logs.data?.find((l) => l.habit_id === h.id)?.value)).length;
  const dayStart = fromLocal({ ...day, hour: 0, minute: 0, second: 0 }, tz);
  const dayEnd = fromLocal({ ...day, hour: 23, minute: 59, second: 59 }, tz);
  const doses = consent.data ? (meds.data ?? []).reduce((n, m) => n + doseSlots(m, dayStart, dayEnd, tz).length, 0) : 0;
  const workouts = workoutPlan.forDate(iso).filter((t) => !(sessions.data ?? []).some((s) => s.template_id === t.id && s.local_date === iso && s.finished_at));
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

// --- Gastos (rascunho; cada item só grava ao confirmar) -----------------------------------------

type ItemState = 'pending' | 'saving' | 'done' | 'error';

export function ExpenseDraftCard({ items, source }: { items: ExpenseItem[]; source: string | null }) {
  const tz = useTz();
  const accounts = useAccounts();
  const cards = useCards();
  const categories = useCategories();
  const create = useCreateTransaction();
  const month = useMonthOverview();
  const [pick, setPick] = useState<{ kind: 'account' | 'card'; id: string } | null>(null);
  const [states, setStates] = useState<ItemState[]>(() => items.map(() => 'pending'));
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
  const chosen = pick ?? (guessed ? { kind: guessed.kind, id: guessed.id } : sources.length === 1 ? { kind: sources[0]!.kind, id: sources[0]!.id } : null);
  const card = chosen?.kind === 'card' ? (cards.data!.find((c) => c.id === chosen.id) ?? null) : null;
  const expenseCats = categories.data!.filter((c) => c.kind === 'expense');
  const categoryOf = (it: ExpenseItem) => (it.category ? (expenseCats.find((c) => c.name === it.category) ?? null) : null);

  // mutateAsync em sequência: com mutate() simultâneo, só o último pedido recebe o aviso de sucesso.
  async function confirm(i: number) {
    if (!chosen || states[i] === 'saving' || states[i] === 'done') return;
    const it = items[i]!;
    setStates((s) => s.map((x, j) => (j === i ? 'saving' : x)));
    try {
      await create.mutateAsync({
        input: {
          type: 'expense',
          amount_cents: it.amountCents,
          description: it.description,
          date: civilToIso(todayIn(tz)),
          account_id: chosen.kind === 'account' ? chosen.id : null,
          card_id: card?.id ?? null,
          to_account_id: null,
          category_id: categoryOf(it)?.id ?? null,
          installments: 1,
          tags: [],
          notes: null,
        },
        card,
      });
      haptic.success();
      setStates((s) => s.map((x, j) => (j === i ? 'done' : x)));
    } catch {
      setStates((s) => s.map((x, j) => (j === i ? 'error' : x)));
    }
  }
  async function confirmAll() {
    for (const i of pendingIdx) await confirm(i);
  }
  const pendingIdx = states.map((s, i) => (s === 'pending' || s === 'error' ? i : -1)).filter((i) => i >= 0);
  const allDone = pendingIdx.length === 0 && !states.includes('saving');
  const livre = month.data?.allocation.livreCents ?? null;

  return (
    <ResultCard
      title={items.length > 1 ? `${items.length} gastos` : allDone ? 'Gasto registrado' : 'Registrar gasto'}
      footer={
        allDone ? (
          <Button label="Ver lançamentos" variant="secondary" compact onPress={() => router.push('/lancamentos')} />
        ) : items.length > 1 ? (
          <Button label="Confirmar todos" compact icon={Check} disabled={!chosen} onPress={() => void confirmAll()} />
        ) : undefined
      }
    >
      {items.map((it, i) => {
        const cat = categoryOf(it);
        const st = states[i];
        return (
          <View key={i} style={[styles.expense, st === 'done' && styles.expenseDone]}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text>{it.description}</Text>
              <Text variant="caption" tone={cat ? 'muted' : 'faint'}>
                {cat ? cat.name : 'sem categoria'} · hoje
              </Text>
            </View>
            <Text variant="heading">{formatBRL(it.amountCents)}</Text>
            {st === 'done' ? (
              <CircleCheck color={colors.success} size={22} />
            ) : (
              <Button label={st === 'error' ? 'Tentar' : 'Confirmar'} compact loading={st === 'saving'} disabled={!chosen} onPress={() => void confirm(i)} />
            )}
          </View>
        );
      })}
      {!allDone ? (
        <>
          <Text variant="caption" tone="muted">
            Pago com
          </Text>
          <View style={styles.chips}>
            {sources.map((s) => (
              <Chip key={s.id} label={s.name} selected={chosen?.id === s.id} onPress={() => setPick({ kind: s.kind, id: s.id })} />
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
        </>
      ) : null}
      {livre !== null ? (
        <View style={styles.livre}>
          <Text variant="caption" tone="muted" style={{ flex: 1 }}>
            {states.includes('done') ? 'Livre no mês depois disso' : 'Livre no mês agora'}
          </Text>
          <Text variant="label" tone={livre < 0 ? 'danger' : 'accent'}>
            {month.queries.tx.isFetching ? '…' : formatBRL(livre)}
          </Text>
        </View>
      ) : null}
    </ResultCard>
  );
}

// --- Posso comprar? -----------------------------------------------------------------------------

export function CanBuyCard({ item, priceCents }: { item: string; priceCents: number }) {
  return (
    <ResultCard title="Posso comprar?">
      <CanIBuyPanel initialItem={item} initialPriceCents={priceCents} />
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
  expense: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.md, backgroundColor: colors.surface2 },
  expenseDone: { opacity: 0.75 },
  livre: { flexDirection: 'row', alignItems: 'center', paddingTop: space.sm, borderTopWidth: 1, borderTopColor: colors.border },
  stat: { flex: 1, backgroundColor: colors.surface2, borderRadius: radius.md, padding: space.sm, alignItems: 'center' },
});
