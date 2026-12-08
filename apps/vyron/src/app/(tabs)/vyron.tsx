import { router } from 'expo-router';
import { Plus, SendHorizontal, ShieldCheck } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, type ScrollViewInstance, StyleSheet, View } from 'react-native';
import { TextInput } from '@/ui/components/TextInput';
import { SafeAreaView } from 'react-native-safe-area-context';

import { type ChatBubble, TOOL_LABELS, useLatestConversation, useMessages, useSendMessage } from '@/features/assistant/chat';
import { Chip, Orb, Text } from '@/ui/components';
import { colors, fonts, fontSize, radius, space } from '@/ui/tokens';

const SUGGESTIONS = ['Como está minha semana?', 'O que tenho amanhã?', 'Crie uma tarefa para amanhã: '];

export default function VyronScreen() {
  const latest = useLatestConversation();
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [fresh, setFresh] = useState(false); // "nova conversa" ignora a mais recente
  const activeId = fresh ? conversationId : (conversationId ?? latest.data ?? null);
  const messages = useMessages(activeId);
  const send = useSendMessage();
  const [text, setText] = useState('');
  const [local, setLocal] = useState<ChatBubble[]>([]);
  const scroll = useRef<ScrollViewInstance>(null);

  const bubbles = [...(messages.data ?? []), ...local];
  useEffect(() => {
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
  }, [bubbles.length, send.isPending]);

  function submit(value = text) {
    const message = value.trim();
    if (!message || send.isPending) return;
    setText('');
    setLocal([{ id: 'local-user', role: 'user', content: message }]);
    send.mutate(
      { conversationId: activeId, message },
      {
        onSuccess: (data) => {
          setConversationId(data.conversation_id);
          setLocal([]);
        },
        onError: (e) =>
          setLocal([
            { id: 'local-user', role: 'user', content: message },
            { id: 'local-error', role: 'assistant', content: e.message, error: true },
          ]),
      },
    );
  }

  function newConversation() {
    setFresh(true);
    setConversationId(null);
    setLocal([]);
  }

  const empty = bubbles.length === 0 && !send.isPending;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Orb size={32} />
        <Text variant="heading" style={{ flex: 1 }}>
          Vyron
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Permissões" onPress={() => router.push('/permissoes')} style={styles.headerBtn}>
          <ShieldCheck color={colors.textMuted} size={20} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Nova conversa" onPress={newConversation} style={styles.headerBtn}>
          <Plus color={colors.textMuted} size={20} />
        </Pressable>
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView ref={scroll} contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled">
          {empty ? (
            <View style={styles.empty}>
              <Orb size={112} />
              <Text variant="title" style={styles.center}>
                Como posso{' '}
                <Text variant="serif" tone="accent">
                  ajudar?
                </Text>
              </Text>
              <Text tone="muted" style={styles.center}>
                Pergunto e registro na sua agenda e tarefas, conforme as permissões que você liberar.
              </Text>
              <View style={styles.suggestions}>
                {SUGGESTIONS.map((s) => (
                  <Chip key={s} label={s.trim()} onPress={() => (s.endsWith(': ') ? setText(s) : submit(s))} />
                ))}
              </View>
            </View>
          ) : null}
          {messages.isPending && activeId ? <ActivityIndicator color={colors.accent} /> : null}
          {bubbles.map((b) => (
            <View key={b.id} style={[styles.bubble, b.role === 'user' ? styles.user : styles.assistant, b.error && styles.error]}>
              {b.tools?.length ? (
                <Text variant="caption" tone="accent">
                  {b.tools.filter((t) => t !== 'vyron_get_context').map((t) => TOOL_LABELS[t] ?? t).join(' · ')}
                </Text>
              ) : null}
              <Text tone={b.error ? 'danger' : 'default'}>{b.content}</Text>
            </View>
          ))}
          {send.isPending ? (
            <View style={[styles.bubble, styles.assistant, styles.typing]}>
              <ActivityIndicator color={colors.accent} size="small" />
              <Text variant="caption" tone="muted">
                Pensando…
              </Text>
            </View>
          ) : null}
        </ScrollView>

        <View style={styles.inputBar}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Pergunte ao Vyron…"
            placeholderTextColor={colors.textFaint}
            selectionColor={colors.accent}
            multiline
            maxLength={4000}
            style={styles.input}
            accessibilityLabel="Mensagem para o Vyron"
            onSubmitEditing={() => submit()}
            blurOnSubmit
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Enviar"
            disabled={!text.trim() || send.isPending}
            onPress={() => submit()}
            style={[styles.send, (!text.trim() || send.isPending) && { opacity: 0.4 }]}
          >
            <SendHorizontal color={colors.text} size={20} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.sm },
  headerBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' },
  list: { padding: space.lg, gap: space.md, paddingBottom: space.xl, width: '100%', maxWidth: 760, alignSelf: 'center', flexGrow: 1 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.lg, paddingVertical: space.xxl },
  center: { textAlign: 'center', maxWidth: 420 },
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, justifyContent: 'center' },
  bubble: { maxWidth: '85%', padding: space.md, borderRadius: radius.lg, gap: space.xs },
  user: { alignSelf: 'flex-end', backgroundColor: colors.petrol, borderBottomRightRadius: radius.sm },
  assistant: { alignSelf: 'flex-start', backgroundColor: colors.surface1, borderWidth: 1, borderColor: colors.border, borderBottomLeftRadius: radius.sm },
  error: { borderColor: 'rgba(242,107,107,0.5)' },
  typing: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space.sm,
    marginHorizontal: space.lg,
    marginBottom: 100, // acima da barra de abas flutuante
    padding: 6,
    paddingLeft: space.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
    width: undefined,
    maxWidth: 760,
    alignSelf: 'stretch',
  },
  input: { flex: 1, color: colors.text, fontFamily: fonts.regular, fontSize: fontSize.md, maxHeight: 120, paddingVertical: 10 },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.petrol, alignItems: 'center', justifyContent: 'center' },
});
