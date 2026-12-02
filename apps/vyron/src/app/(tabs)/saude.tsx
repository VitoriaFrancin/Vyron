import { describeWeekdays, doseSlots, formatUnits, fromLocal, needsRefill, stockDaysLeft, today as todayIn } from '@vyron/core';
import { router } from 'expo-router';
import { Check, ChevronRight, Dumbbell, HeartPulse, Pill, Plus, ShieldCheck, Undo2, Utensils, X } from 'lucide-react-native';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { TodayWorkoutCard } from '@/features/fitness/TodayWorkoutCard';
import { type Dose, sameInstant, useDoses, useHealthConsent, useMarkDose, useMedications, useSetHealthConsent } from '@/features/health/api';
import { useProfile } from '@/features/profile/useProfile';
import { confirmAction } from '@/lib/confirm';
import { Button, Card, Screen, Text } from '@/ui/components';
import { colors, radius, space } from '@/ui/tokens';

export default function SaudeScreen() {
  const consent = useHealthConsent();
  const setConsent = useSetHealthConsent();

  if (consent.isPending) {
    return (
      <Screen title="Saúde">
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }
  if (consent.isError) {
    return (
      <Screen title="Saúde">
        <Text tone="danger">Não foi possível carregar. Verifique a conexão.</Text>
      </Screen>
    );
  }
  if (!consent.data) {
    return (
      <Screen title="Saúde">
        <WorkoutsSection />
        <Card title="Remédios · antes de começar" highlight>
          <View style={styles.rowIcon}>
            <ShieldCheck color={colors.accent} size={22} />
            <Text variant="heading">Seus dados de saúde</Text>
          </View>
          <Text>Remédios e doses são dados sensíveis pela LGPD. Para guardar, o Vyron precisa do seu consentimento.</Text>
          <View style={{ gap: 6 }}>
            <Text tone="muted">• Ficam só na sua conta do Vyron, protegidos por senha.</Text>
            <Text tone="muted">• Nenhuma IA acessa: nem o chat, nem o conector do Claude.</Text>
            <Text tone="muted">• A notificação mostra o nome do remédio. Na tela bloqueada, o Android esconde o conteúdo se estiver configurado para isso.</Text>
            <Text tone="muted">• Você pode revogar quando quiser; o cadastro para de funcionar até consentir de novo.</Text>
          </View>
          {setConsent.isError ? <Text tone="danger">Não foi possível registrar.</Text> : null}
          <Button label="Concordo, quero usar" icon={Check} loading={setConsent.isPending} onPress={() => setConsent.mutate(true)} />
        </Card>
      </Screen>
    );
  }
  return <Medicines onRevoke={() => setConsent.mutate(false)} />;
}

function Medicines({ onRevoke }: { onRevoke: () => void }) {
  const tz = useProfile().data?.timezone ?? 'America/Sao_Paulo';
  const today = todayIn(tz);
  const dayStart = fromLocal({ ...today, hour: 0, minute: 0, second: 0 }, tz);
  const dayEnd = fromLocal({ ...today, hour: 23, minute: 59, second: 59 }, tz);
  const meds = useMedications();
  const doses = useDoses(dayStart.toISOString(), dayEnd.toISOString());
  const mark = useMarkDose();
  const now = Date.now();

  const slots = (meds.data ?? [])
    .flatMap((m) => doseSlots(m, dayStart, dayEnd, tz).map((s) => ({ med: m, ...s })))
    .sort((a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime());
  const statusOf = (medId: string, at: Date): Dose['status'] =>
    doses.data?.find((d) => d.medication_id === medId && sameInstant(d.scheduled_at, at.toISOString()))?.status ?? 'pending';
  const taken = slots.filter((s) => statusOf(s.med.id, s.scheduledAt) === 'taken').length;

  return (
    <Screen
      title="Saúde"
      right={
        <Pressable accessibilityRole="button" accessibilityLabel="Adicionar remédio" onPress={() => router.push('/remedio/novo')} style={styles.add}>
          <Plus color={colors.text} size={20} />
        </Pressable>
      }
    >
      <WorkoutsSection />
      {meds.isPending ? <ActivityIndicator color={colors.accent} /> : null}
      {meds.isError || doses.isError ? <Text tone="danger">Não foi possível carregar.</Text> : null}

      {meds.data?.length === 0 ? (
        <Card>
          <View style={styles.rowIcon}>
            <Pill color={colors.petrolLight} size={20} />
            <Text variant="heading">Nenhum remédio</Text>
          </View>
          <Text tone="muted">Cadastre com horários e dose. Na hora, chega uma notificação com os botões Tomei e Pular.</Text>
          <Button label="Adicionar remédio" icon={Plus} onPress={() => router.push('/remedio/novo')} />
        </Card>
      ) : null}

      {slots.length ? (
        <Card title={`Hoje · ${taken} de ${slots.length}`}>
          {slots.map((s) => {
            const status = statusOf(s.med.id, s.scheduledAt);
            const late = status === 'pending' && s.scheduledAt.getTime() < now - 30 * 60_000;
            const iso = s.scheduledAt.toISOString();
            return (
              <View key={`${s.med.id}${iso}`} style={styles.dose}>
                <Text variant="label" tone={late ? 'danger' : 'muted'} style={{ width: 46 }}>
                  {s.time}
                </Text>
                <View style={{ flex: 1 }}>
                  <Text tone={status === 'pending' ? 'default' : 'muted'} style={status === 'skipped' ? { textDecorationLine: 'line-through' } : undefined}>
                    {s.med.name}
                  </Text>
                  <Text variant="caption" tone={late ? 'danger' : 'faint'}>
                    {s.med.dose}
                    {late ? ' · atrasada' : status === 'taken' ? ' · tomada' : status === 'skipped' ? ' · pulada' : ''}
                  </Text>
                </View>
                {status === 'pending' ? (
                  <>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Pular ${s.med.name} das ${s.time}`}
                      onPress={() => mark.mutate({ medicationId: s.med.id, scheduledAt: iso, status: 'skipped' })}
                      style={styles.ghostBtn}
                      hitSlop={6}
                    >
                      <X color={colors.textMuted} size={18} />
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Tomei ${s.med.name} das ${s.time}`}
                      onPress={() => mark.mutate({ medicationId: s.med.id, scheduledAt: iso, status: 'taken' })}
                      style={styles.takeBtn}
                      hitSlop={6}
                    >
                      <Check color={colors.text} size={18} />
                    </Pressable>
                  </>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Desfazer ${s.med.name} das ${s.time}`}
                    onPress={() => mark.mutate({ medicationId: s.med.id, scheduledAt: iso, status: 'pending' })}
                    style={styles.ghostBtn}
                    hitSlop={6}
                  >
                    {status === 'taken' ? <Check color={colors.success} size={18} /> : <Undo2 color={colors.textMuted} size={18} />}
                  </Pressable>
                )}
              </View>
            );
          })}
          {mark.isError ? <Text tone="danger">Não foi possível marcar. Tente de novo.</Text> : null}
        </Card>
      ) : meds.data?.length ? (
        <Card>
          <Text tone="muted">Nenhuma dose hoje.</Text>
        </Card>
      ) : null}

      {meds.data?.length ? (
        <Card title="Remédios">
          {meds.data.map((m) => {
            const left = stockDaysLeft(m);
            const refill = needsRefill(m, today);
            return (
              <Pressable key={m.id} accessibilityRole="button" onPress={() => router.push(`/remedio/${m.id}`)} style={styles.med}>
                <Pill color={refill ? colors.warning : colors.petrolLight} size={18} />
                <View style={{ flex: 1 }}>
                  <Text>{m.name}</Text>
                  <Text variant="caption" tone="faint">
                    {m.dose} · {m.times.join(', ')} · {describeWeekdays(m.weekdays)}
                  </Text>
                  {m.stock_units !== null ? (
                    <Text variant="caption" tone={refill ? 'danger' : 'muted'}>
                      Restam {formatUnits(m.stock_units)} · ~{left} dia{left === 1 ? '' : 's'}
                      {refill ? ' · hora de repor' : ''}
                    </Text>
                  ) : null}
                </View>
                <ChevronRight color={colors.textFaint} size={16} />
              </Pressable>
            );
          })}
        </Card>
      ) : null}

      <Card>
        <View style={styles.rowIcon}>
          <HeartPulse color={colors.textFaint} size={16} />
          <Text variant="caption" tone="faint" style={{ flex: 1 }}>
            Medidas corporais e ciclo chegam numa próxima fase. Nenhuma IA acessa seus dados de saúde, treinos ou alimentação.
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            confirmAction(
              'Revogar consentimento',
              'Os dados ficam guardados, mas o Vyron para de registrar doses e cadastros de saúde até você consentir de novo. Para apagar de vez, exclua cada remédio (apaga também o histórico de doses).',
              'Revogar',
              onRevoke,
            )
          }
          hitSlop={8}
        >
          <Text variant="caption" tone="muted" style={{ textDecorationLine: 'underline' }}>
            Revogar consentimento de saúde
          </Text>
        </Pressable>
      </Card>
    </Screen>
  );
}

function WorkoutsSection() {
  return (
    <>
      <TodayWorkoutCard />
      <Pressable accessibilityRole="button" onPress={() => router.push('/treinos')} style={styles.nav}>
        <Dumbbell color={colors.petrolLight} size={20} />
        <View style={{ flex: 1 }}>
          <Text>Treinos</Text>
          <Text variant="caption" tone="faint">
            Fichas, frequência e evolução de carga
          </Text>
        </View>
        <ChevronRight color={colors.textFaint} size={16} />
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => router.push('/alimentacao')} style={styles.nav}>
        <Utensils color={colors.petrolLight} size={20} />
        <View style={{ flex: 1 }}>
          <Text>Alimentação</Text>
          <Text variant="caption" tone="faint">
            Diário, água, plano alimentar e semana
          </Text>
        </View>
        <ChevronRight color={colors.textFaint} size={16} />
      </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
  nav: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surface1,
    borderWidth: 1,
    borderColor: colors.border,
  },
  add: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.petrol, alignItems: 'center', justifyContent: 'center' },
  rowIcon: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  dose: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 6 },
  med: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 6 },
  takeBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  ghostBtn: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
