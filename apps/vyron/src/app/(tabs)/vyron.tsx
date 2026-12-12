import { type ExpenseItem, greetingFor, parseCommand } from '@vyron/core';
import { useQueryClient } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { CalendarDays, Droplet, History, MessageSquare, PenLine, Plus, RotateCcw, SendHorizontal, ShieldCheck, Wallet } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, KeyboardAvoidingView, Platform, Pressable, ScrollView, type ScrollViewInstance, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { CanBuyCard, DaySummaryCard, ExpenseDraftCard, FinanceSummaryCard, WaterCard } from '@/features/assistant/cards';
import { TOOL_LABELS, useConversations, useMessages, useSendMessage } from '@/features/assistant/chat';
import { MessageText } from '@/features/assistant/MessageText';
import { useProfile } from '@/features/profile/useProfile';
import { ActionTile, Chip, IconButton, Orb, Sheet, Skeleton, Text } from '@/ui/components';
import { TextInput } from '@/ui/components/TextInput';
import { haptic } from '@/ui/haptics';
import { colors, fonts, fontSize, radius, space } from '@/ui/tokens';
import { useKeyboardOpen } from '@/ui/useKeyboard';

type Item =
  | { id: string; kind: 'user'; text: string }
  | { id: string; kind: 'ai'; text: string; tools: string[] }
  | { id: string; kind: 'error'; text: string; retry: string }
  | { id: string; kind: 'finance' }
  | { id: string; kind: 'day'; when: 'today' | 'tomorrow' }
  | { id: string; kind: 'water'; ml: number }
  | { id: string; kind: 'can_buy'; item: string; priceCents: number }
  | { id: string; kind: 'expense'; items: ExpenseItem[]; source: string | null };

const SUGGESTIONS = ['posso comprar um tênis de 380?', 'gastei 45 no almoço e 12 no uber', 'O que tenho amanhã?', 'Crie uma tarefa para amanhã: '];
const STEPS = ['Pensando…', 'Consultando seus dados…', 'Montando a resposta…'];
let seq = 0;
const nextId = () => `s${++seq}`;

const AWAY_MS = 10 * 60 * 1000;

export default function VyronScreen() {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardOpen();
  const profile = useProfile();
  // Sempre começa numa conversa nova; as antigas ficam no histórico.
  const [conversationId, setConversationId] = useState<string | null>(null);
  const activeId = conversationId;
  const history = useMessages(activeId);
  const send = useSendMessage();
  const [items, setItems] = useState<Item[]>([]);
  const [text, setText] = useState('');
  const [step, setStep] = useState(0);
  const [showHistory, setShowHistory] = useState(false);
  const conversations = useConversations(showHistory);
  const scroll = useRef<ScrollViewInstance>(null);
  const qc = useQueryClient();

  // Ao voltar para a aba depois de um tempo fora (app em segundo plano ou outra tela), abre uma conversa nova.
  // Idas rápidas (menos de 10 min) mantêm a conversa em andamento.
  const leftAt = useRef<number | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (leftAt.current !== null && Date.now() - leftAt.current > AWAY_MS && !send.isPending) newConversation();
      return () => {
        leftAt.current = Date.now();
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') leftAt.current = Date.now();
      else if (leftAt.current !== null && Date.now() - leftAt.current > AWAY_MS) {
        leftAt.current = null;
        newConversation();
      }
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const t = setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 60);
    return () => clearTimeout(t);
  }, [items.length, send.isPending, history.data?.length]);

  // Mostra em que etapa está enquanto a IA responde (as respostas levam alguns segundos).
  useEffect(() => {
    if (!send.isPending) return setStep(0);
    const a = setTimeout(() => setStep(1), 2500);
    const b = setTimeout(() => setStep(2), 6000);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [send.isPending]);

  function askAi(message: string) {
    send.mutate(
      { conversationId: activeId, message },
      {
        onSuccess: (data) => {
          setConversationId(data.conversation_id);
          setItems((xs) => [...xs, { id: nextId(), kind: 'ai', text: data.reply ?? '', tools: (data.tools_used ?? []).filter((t) => t !== 'vyron_get_context') }]);
        },
        onError: (e) => {
          haptic.error();
          setItems((xs) => [...xs, { id: nextId(), kind: 'error', text: e.message, retry: message }]);
        },
      },
    );
  }

  function submit(value = text) {
    const message = value.trim();
    if (!message || send.isPending) return;
    haptic.press();
    setText('');
    const user: Item = { id: nextId(), kind: 'user', text: message };
    const cmd = parseCommand(message);
    if (cmd.kind === 'ai') {
      setItems((xs) => [...xs, user]);
      askAi(message);
      return;
    }
    const result: Item =
      cmd.kind === 'finance_summary'
        ? { id: nextId(), kind: 'finance' }
        : cmd.kind === 'day_summary'
          ? { id: nextId(), kind: 'day', when: cmd.when }
          : cmd.kind === 'water'
            ? { id: nextId(), kind: 'water', ml: cmd.ml }
            : cmd.kind === 'can_buy'
              ? { id: nextId(), kind: 'can_buy', item: cmd.item, priceCents: cmd.priceCents }
              : { id: nextId(), kind: 'expense', items: cmd.items, source: cmd.source };
    setItems((xs) => [...xs, user, result]);
  }

  function retry(item: Extract<Item, { kind: 'error' }>) {
    setItems((xs) => xs.filter((x) => x.id !== item.id));
    askAi(item.retry);
  }

  function newConversation() {
    setConversationId(null);
    setItems([]);
    setText('');
  }

  function openConversation(id: string) {
    // a conversa pode ter mudado nesta sessão: recarrega o histórico ao abrir
    void qc.invalidateQueries({ queryKey: ['ai_messages', id] });
    setConversationId(id);
    setItems([]);
    setShowHistory(false);
  }

  const past = activeId ? (history.data ?? []) : [];
  const empty = !past.length && !items.length && !(history.isPending && activeId);
  const name = profile.data?.display_name;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <IconButton icon={History} label="Conversas anteriores" onPress={() => setShowHistory(true)} size={40} />
        <View style={styles.headerTitle}>
          <Text variant="label">Vyron</Text>
          <View style={styles.status}>
            <View style={[styles.dot, { backgroundColor: send.isPending ? colors.warning : colors.success }]} />
            <Text variant="caption" tone="muted">
              {send.isPending ? 'processando' : 'pronto'}
            </Text>
          </View>
        </View>
        <IconButton icon={Plus} label="Nova conversa" onPress={newConversation} size={40} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView ref={scroll} contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
          {empty ? (
            <View style={styles.empty}>
              <Orb size={132} />
              <Text variant="title" style={styles.center}>
                {greetingFor(new Date(), profile.data?.timezone ?? 'America/Sao_Paulo')}
                {name ? `, ${name}` : ''}.{'\n'}
                <Text variant="title" tone="muted">
                  Como posso ajudar?
                </Text>
              </Text>
              <View style={styles.grid}>
                <ActionTile icon={Wallet} title="Resumo financeiro" hint="Quanto posso gastar" onPress={() => submit('Resumo financeiro')} />
                <ActionTile icon={CalendarDays} title="Meu dia" hint="Agenda e tarefas" onPress={() => submit('Meu dia')} />
                <ActionTile icon={PenLine} title="Registrar gasto" hint="Diga o valor e onde" onPress={() => setText('gastei ')} />
                <ActionTile icon={Droplet} title="Beber água" hint="+250 ml agora" onPress={() => submit('bebi 250 ml')} />
              </View>
            </View>
          ) : null}

          {history.isPending && activeId && !items.length ? (
            <View style={{ gap: space.md }}>
              <Skeleton width="60%" height={40} />
              <Skeleton width="80%" height={64} />
            </View>
          ) : null}

          {past.map((b) =>
            b.role === 'user' ? (
              <UserBubble key={`h${b.id}`} text={b.content} />
            ) : (
              <AiBubble key={`h${b.id}`} text={b.content} tools={(b.tools ?? []).filter((t) => t !== 'vyron_get_context')} />
            ),
          )}

          {items.map((it) => {
            switch (it.kind) {
              case 'user':
                return <UserBubble key={it.id} text={it.text} />;
              case 'ai':
                return <AiBubble key={it.id} text={it.text} tools={it.tools} />;
              case 'error':
                return (
                  <View key={it.id} style={[styles.ai, styles.errorBox]}>
                    <Text tone="danger">{it.text}</Text>
                    <Pressable accessibilityRole="button" onPress={() => retry(it)} style={styles.retry} hitSlop={8}>
                      <RotateCcw color={colors.text} size={14} />
                      <Text variant="label">Tentar de novo</Text>
                    </Pressable>
                  </View>
                );
              case 'finance':
                return <FinanceSummaryCard key={it.id} />;
              case 'day':
                return <DaySummaryCard key={it.id} when={it.when} />;
              case 'water':
                return <WaterCard key={it.id} id={it.id} ml={it.ml} />;
              case 'can_buy':
                return <CanBuyCard key={it.id} item={it.item} priceCents={it.priceCents} />;
              case 'expense':
                return <ExpenseDraftCard key={it.id} items={it.items} source={it.source} />;
            }
          })}

          {send.isPending ? (
            <View style={styles.thinking} accessibilityLiveRegion="polite">
              <Orb size={28} active still />
              <Text variant="label" tone="muted">
                {STEPS[step]}
              </Text>
            </View>
          ) : null}
        </ScrollView>

        <View style={[styles.composerWrap, { paddingBottom: keyboard ? space.sm : 72 + Math.max(insets.bottom, space.sm) }]}>
          {!empty && !text ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quick} keyboardShouldPersistTaps="handled">
              <Chip label="Resumo financeiro" onPress={() => submit('Resumo financeiro')} />
              <Chip label="Meu dia" onPress={() => submit('Meu dia')} />
              <Chip label="+250 ml de água" onPress={() => submit('bebi 250 ml')} />
              <Chip label="Amanhã" onPress={() => submit('O que tenho amanhã?')} />
            </ScrollView>
          ) : null}
          {empty && !text ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quick} keyboardShouldPersistTaps="handled">
              {SUGGESTIONS.map((s) => (
                <Chip key={s} label={s.trim()} onPress={() => (s.endsWith(': ') ? setText(s) : submit(s))} />
              ))}
            </ScrollView>
          ) : null}
          <View style={styles.composer}>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="Pergunte ou dê um comando…"
              placeholderTextColor={colors.textFaint}
              selectionColor={colors.accent}
              multiline
              maxLength={4000}
              style={styles.input}
              accessibilityLabel="Mensagem para o Vyron"
              onSubmitEditing={() => submit()}
              submitBehavior="submit"
              returnKeyType="send"
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Enviar"
              disabled={!text.trim() || send.isPending}
              onPress={() => submit()}
              style={({ pressed }) => [styles.send, (!text.trim() || send.isPending) && styles.sendOff, pressed && { transform: [{ scale: 0.92 }] }]}
            >
              <SendHorizontal color={colors.onPrimary} size={20} />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>

      <Sheet visible={showHistory} title="Conversas" onClose={() => setShowHistory(false)}>
        <Pressable accessibilityRole="button" onPress={() => (newConversation(), setShowHistory(false))} style={styles.convRow}>
          <Plus color={colors.accent} size={18} />
          <Text tone="accent">Nova conversa</Text>
        </Pressable>
        {conversations.isPending ? <Skeleton height={44} /> : null}
        {conversations.isError ? <Text tone="danger">Não foi possível carregar.</Text> : null}
        {conversations.data?.map((c) => (
          <Pressable key={c.id} accessibilityRole="button" onPress={() => openConversation(c.id)} style={[styles.convRow, c.id === activeId && styles.convActive]}>
            <MessageSquare color={colors.textMuted} size={18} />
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1}>{c.title}</Text>
              <Text variant="caption" tone="faint">
                {new Date(c.updated_at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
              </Text>
            </View>
          </Pressable>
        ))}
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setShowHistory(false);
            router.push('/permissoes');
          }}
          style={styles.convRow}
        >
          <ShieldCheck color={colors.textMuted} size={18} />
          <View style={{ flex: 1 }}>
            <Text>Permissões da IA</Text>
            <Text variant="caption" tone="faint">
              O que o Vyron pode ler e alterar
            </Text>
          </View>
        </Pressable>
        <Text variant="caption" tone="faint">
          Resumo financeiro, meu dia, água e gastos são resolvidos no próprio aparelho, sem IA, e não ficam no histórico. As demais perguntas vão para a IA (Groq),
          sem dados de saúde ou finanças.
        </Text>
      </Sheet>
    </SafeAreaView>
  );
}

function UserBubble({ text }: { text: string }) {
  return (
    <View style={styles.user}>
      <Text>{text}</Text>
    </View>
  );
}

function AiBubble({ text, tools }: { text: string; tools: string[] }) {
  return (
    <View style={styles.ai}>
      {tools.length ? (
        <View style={styles.tools}>
          {[...new Set(tools)].map((t) => (
            <View key={t} style={styles.tool}>
              <Text variant="caption" tone="accent">
                ✓ {TOOL_LABELS[t] ?? t}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      {text ? <MessageText content={text} /> : <Text tone="muted">(sem resposta em texto)</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.sm },
  headerTitle: { flex: 1, alignItems: 'center' },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  list: { padding: space.lg, gap: space.md, width: '100%', maxWidth: 640, alignSelf: 'center', flexGrow: 1 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.xl, paddingVertical: space.lg },
  center: { textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, width: '100%' },
  user: { alignSelf: 'flex-end', maxWidth: '85%', backgroundColor: colors.petrolDeep, borderRadius: radius.lg, borderBottomRightRadius: radius.sm, padding: space.md },
  ai: { alignSelf: 'stretch', backgroundColor: colors.surface1, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: space.lg, gap: space.sm },
  errorBox: { borderColor: 'rgba(242,107,107,0.4)' },
  retry: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 6, paddingHorizontal: space.md, borderRadius: radius.pill, backgroundColor: colors.surface2 },
  tools: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tool: { paddingHorizontal: space.sm, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: colors.surface2 },
  thinking: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm },
  composerWrap: { paddingHorizontal: space.lg, gap: space.sm, width: '100%', maxWidth: 640, alignSelf: 'center' },
  quick: { gap: space.sm, paddingRight: space.lg },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space.sm,
    padding: 6,
    paddingLeft: space.lg,
    borderRadius: radius.xl,
    backgroundColor: colors.surface1,
    borderWidth: 1,
    borderColor: colors.border,
  },
  input: { flex: 1, color: colors.text, fontFamily: fonts.regular, fontSize: fontSize.md, maxHeight: 120, minHeight: 44, paddingVertical: 10 },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.petrol, alignItems: 'center', justifyContent: 'center' },
  sendOff: { backgroundColor: colors.surface3 },
  convRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, paddingHorizontal: space.sm, borderRadius: radius.md, minHeight: 48 },
  convActive: { backgroundColor: colors.surface2 },
});
