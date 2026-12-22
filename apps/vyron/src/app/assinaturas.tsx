import { formatBRL } from '@vyron/core';
import { Pause, Pencil, Play, Plus, Tv } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { type RecurringRule, useAccounts, useCards, useRecurring, useRecurringSpent, useSetRecurringActive } from '@/features/finance/api';
import { RuleForm } from '@/features/finance/RuleForm';
import { BigNumber, Card, IconButton, Screen, SkeletonCard, Text } from '@/ui/components';
import { colors, radius, space } from '@/ui/tokens';

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const monthYear = (iso: string) => `${MONTHS[Number(iso.slice(5, 7)) - 1]}/${iso.slice(0, 4)}`;

/** Assinaturas: quanto custam por mês e por ano, desde quando e quanto já foi (inspirado no Contavo). */
export default function AssinaturasScreen() {
  const rules = useRecurring();
  const spent = useRecurringSpent();
  const accounts = useAccounts();
  const cards = useCards();
  const setActive = useSetRecurringActive();
  const [editing, setEditing] = useState<RecurringRule | 'new' | null>(null);

  const subs = (rules.data ?? []).filter((r) => r.subscription);
  const active = subs.filter((r) => r.active);
  const paused = subs.filter((r) => !r.active);
  const monthly = active.reduce((s, r) => s + r.amount_cents, 0);
  const sourceName = (r: RecurringRule) =>
    r.card_id ? (cards.data?.find((c) => c.id === r.card_id)?.name ?? 'cartão') : (accounts.data?.find((a) => a.id === r.account_id)?.name ?? 'conta');

  return (
    <Screen title="Assinaturas" right={<IconButton icon={Plus} label="Nova assinatura" onPress={() => setEditing('new')} variant="primary" />}>
      {editing ? <RuleForm rule={editing === 'new' ? null : editing} subscriptionDefault onDone={() => setEditing(null)} /> : null}
      {rules.isPending ? <SkeletonCard /> : null}
      {rules.isError ? <Text tone="danger">Não foi possível carregar.</Text> : null}

      {rules.data ? (
        <Card>
          <Text variant="caption" tone="muted">
            {active.length} {active.length === 1 ? 'ativa' : 'ativas'} · por mês
          </Text>
          <BigNumber main={formatBRL(monthly)} size="title" />
          <Text variant="caption" tone="muted">
            {formatBRL(monthly * 12)} por ano
          </Text>
        </Card>
      ) : null}

      {rules.data && subs.length === 0 && !editing ? (
        <Card>
          <Text tone="muted">
            Nenhuma assinatura ainda. Toque em + para cadastrar (Netflix, Spotify, academia…). Ela é lançada sozinha todo mês no dia escolhido. Recorrências que você já tem podem ser marcadas como assinatura em Recorrências → editar.
          </Text>
        </Card>
      ) : null}

      {[...active, ...paused].map((r) => {
        const s = spent.data?.get(r.id);
        return (
          <Card key={r.id}>
            <View style={styles.head}>
              <View style={[styles.badge, !r.active && { opacity: 0.5 }]}>
                <Tv color={colors.accent} size={18} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text numberOfLines={1} tone={r.active ? 'default' : 'faint'}>
                  {r.description}
                </Text>
                <Text variant="caption" tone="faint" numberOfLines={1}>
                  todo dia {r.day_of_month} · {sourceName(r)}
                  {r.active ? '' : ' · pausada'}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text variant="label">{formatBRL(r.amount_cents)}</Text>
                <Text variant="caption" tone="faint">
                  {formatBRL(r.amount_cents * 12)}/ano
                </Text>
              </View>
            </View>
            <View style={styles.stats}>
              <View style={{ flexShrink: 1, gap: 2 }}>
                <Text variant="caption" tone="faint">
                  Assinante desde
                </Text>
                <Text variant="label">{monthYear(r.start_date)}</Text>
              </View>
              <View style={{ flexShrink: 1, gap: 2, alignItems: 'flex-end' }}>
                <Text variant="caption" tone="faint">
                  Já gasto{s ? ` · ${s.count} ${s.count === 1 ? 'mês' : 'meses'}` : ''}
                </Text>
                <Text variant="label">{formatBRL(s?.cents ?? 0)}</Text>
              </View>
            </View>
            <View style={styles.actions}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Editar ${r.description}`} onPress={() => setEditing(r)} hitSlop={8} style={styles.action}>
                <Pencil color={colors.textMuted} size={15} />
                <Text variant="caption" tone="muted">
                  Editar
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={r.active ? `Pausar ${r.description}` : `Retomar ${r.description}`}
                onPress={() => setActive.mutate({ id: r.id, active: !r.active })}
                hitSlop={8}
                style={styles.action}
              >
                {r.active ? <Pause color={colors.textMuted} size={15} /> : <Play color={colors.textMuted} size={15} />}
                <Text variant="caption" tone="muted">
                  {r.active ? 'Cancelei' : 'Voltei a assinar'}
                </Text>
              </Pressable>
            </View>
          </Card>
        );
      })}
      {setActive.isError ? <Text tone="danger">Não foi possível concluir.</Text> : null}

      {subs.length ? (
        <Text variant="caption" tone="faint">
          "Já gasto" soma o que o Vyron lançou por essa assinatura. Meses antes de você cadastrá-la só contam se o início for no passado.
        </Text>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  badge: { width: 36, height: 36, borderRadius: radius.md, backgroundColor: colors.petrolDeep, alignItems: 'center', justifyContent: 'center' },
  stats: { flexDirection: 'row', justifyContent: 'space-between', gap: space.sm },
  actions: { flexDirection: 'row', gap: space.lg, justifyContent: 'flex-end' },
  action: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
