import { civilFromIso, parseQuickTask, PRIORITY_LABELS, today as todayIn } from '@vyron/core';
import { CalendarDays, Clock, Flag, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { useProfile } from '@/features/profile/useProfile';
import { Text, useToast } from '@/ui/components';
import { TextInput } from '@/ui/components/TextInput';
import { haptic } from '@/ui/haptics';
import { colors, fonts, fontSize, radius, space } from '@/ui/tokens';

import { useCreateTask } from './api';
import { syncReminder } from './reminders';

/** Tarefa com horário avisa 30 min antes (dá para mudar ou tirar na própria tarefa). */
const DEFAULT_REMINDER_MIN = 30;

const DOW = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
function dateLabel(iso: string, todayIso: string) {
  const d = civilFromIso(iso);
  const t = civilFromIso(todayIso);
  const diff = Math.round((Date.UTC(d.year, d.month - 1, d.day) - Date.UTC(t.year, t.month - 1, t.day)) / 86400000);
  if (diff === 0) return 'hoje';
  if (diff === 1) return 'amanhã';
  const wd = DOW[new Date(Date.UTC(d.year, d.month - 1, d.day)).getUTCDay()];
  return `${wd}, ${String(d.day).padStart(2, '0')}/${String(d.month).padStart(2, '0')}`;
}

/**
 * Campo "Nova tarefa…" que entende data, hora e prioridade escritas junto ("dentista amanhã 15h", "pagar luz dia 20 !!").
 * Mostra o que entendeu antes de salvar; sem data no texto, usa o dia selecionado.
 */
export function QuickAdd({ dueDate, placeholder }: { dueDate: string | null; placeholder: string }) {
  const tz = useProfile().data?.timezone ?? 'America/Sao_Paulo';
  const [text, setText] = useState('');
  const create = useCreateTask();
  const toast = useToast();
  const today = todayIn(tz);
  const todayIso = `${today.year}-${String(today.month).padStart(2, '0')}-${String(today.day).padStart(2, '0')}`;
  const parsed = text.trim() ? parseQuickTask(text, today, dueDate) : null;
  const valid = Boolean(parsed && parsed.title.length > 0 && parsed.title.length <= 200);

  function submit() {
    if (!parsed || !valid || create.isPending) return;
    haptic.press();
    const p = parsed;
    create.mutate(
      { title: p.title, due_date: p.due_date, due_time: p.due_time, priority: p.priority },
      {
        onSuccess: async (id) => {
          setText('');
          let reminder = '';
          if (p.due_time && p.due_date) {
            try {
              const ok = await syncReminder({ kind: 'task', id }, DEFAULT_REMINDER_MIN, { due_date: p.due_date, due_time: p.due_time, timezone: tz });
              if (ok) reminder = ' · aviso 30 min antes';
            } catch {
              reminder = ' · não consegui agendar o aviso';
            }
          }
          toast.success(`Tarefa criada${p.due_date ? ` para ${dateLabel(p.due_date, todayIso)}` : ''}${p.due_time ? ` às ${p.due_time}` : ''}${reminder}`);
        },
        onError: () => toast.error('Não foi possível salvar. Verifique a conexão.'),
      },
    );
  }

  return (
    <View style={{ gap: space.xs }}>
      <View style={styles.bar}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={placeholder}
          placeholderTextColor={colors.textFaint}
          selectionColor={colors.accent}
          onSubmitEditing={submit}
          returnKeyType="done"
          maxLength={220}
          style={styles.input}
          accessibilityLabel="Nova tarefa"
          accessibilityHint='Pode escrever a data e a hora juntas, como "dentista amanhã 15h"'
        />
        <Pressable accessibilityRole="button" accessibilityLabel="Adicionar tarefa" disabled={!valid} onPress={submit} style={[styles.add, !valid && { opacity: 0.4 }]}>
          {create.isPending ? <ActivityIndicator color={colors.onPrimary} /> : <Plus color={colors.onPrimary} size={20} />}
        </Pressable>
      </View>
      {parsed && (parsed.matched.length || parsed.due_date) ? (
        <View style={styles.preview} accessibilityLiveRegion="polite">
          <Text variant="caption" tone="muted" numberOfLines={1} style={{ flexShrink: 1 }}>
            {parsed.title}
          </Text>
          {parsed.due_date ? (
            <View style={styles.pill}>
              <CalendarDays color={colors.accent} size={12} />
              <Text variant="caption" tone="accent">
                {dateLabel(parsed.due_date, todayIso)}
              </Text>
            </View>
          ) : null}
          {parsed.due_time ? (
            <View style={styles.pill}>
              <Clock color={colors.accent} size={12} />
              <Text variant="caption" tone="accent">
                {parsed.due_time} · aviso 30 min antes
              </Text>
            </View>
          ) : null}
          {parsed.priority ? (
            <View style={styles.pill}>
              <Flag color={colors.warning} size={12} />
              <Text variant="caption" style={{ color: colors.warning }}>
                {PRIORITY_LABELS[parsed.priority as 0 | 1 | 2 | 3] ?? 'prioridade'}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface1,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingLeft: space.lg,
    padding: 6,
    gap: space.sm,
  },
  input: { flex: 1, color: colors.text, fontFamily: fonts.regular, fontSize: fontSize.md, minHeight: 44 },
  add: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.petrol, alignItems: 'center', justifyContent: 'center' },
  preview: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: space.sm, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: colors.surface2 },
});
