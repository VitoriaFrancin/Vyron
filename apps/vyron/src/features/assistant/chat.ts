import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

export type ChatBubble = { id: string; role: 'user' | 'assistant'; content: string; tools?: string[]; pending?: boolean; error?: boolean };

/** Conversa mais recente (o chat abre nela). */
export function useLatestConversation() {
  return useQuery({
    queryKey: ['ai_conversation_latest'],
    queryFn: async (): Promise<string | null> => {
      const { data, error } = await supabase.from('ai_conversations').select('id').order('updated_at', { ascending: false }).limit(1).maybeSingle();
      if (error) throw error;
      return data?.id ?? null;
    },
  });
}

/** Mensagens visíveis (a usuária e as respostas finais; chamadas de ferramenta viram etiquetas). */
export function useMessages(conversationId: string | null) {
  return useQuery({
    enabled: conversationId !== null,
    queryKey: ['ai_messages', conversationId],
    queryFn: async (): Promise<ChatBubble[]> => {
      const { data, error } = await supabase
        .from('ai_messages')
        .select('id, role, content, tool_name')
        .eq('conversation_id', conversationId!)
        .order('id')
        .limit(200);
      if (error) throw error;
      const out: ChatBubble[] = [];
      let tools: string[] = [];
      for (const m of data) {
        if (m.role === 'tool') tools.push(m.tool_name ?? '');
        else if (m.role === 'user') {
          out.push({ id: String(m.id), role: 'user', content: m.content });
          tools = [];
        } else if (m.content.trim()) {
          out.push({ id: String(m.id), role: 'assistant', content: m.content, tools: [...new Set(tools)] });
          tools = [];
        }
      }
      return out;
    },
  });
}

type Reply = { conversation_id: string; reply?: string; tools_used?: string[]; message?: string; error?: string };

export function useSendMessage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ conversationId, message }: { conversationId: string | null; message: string }): Promise<Reply> => {
      const { data, error } = await supabase.functions.invoke<Reply>('ai-chat', {
        method: 'POST',
        body: { ...(conversationId ? { conversation_id: conversationId } : {}), message },
      });
      if (error) {
        // Respostas 4xx/5xx trazem a mensagem amigável no corpo.
        const ctx = (error as { context?: Response }).context;
        const body = ctx ? await ctx.json().catch(() => null) : null;
        throw new Error(body?.message ?? 'Não consegui falar com o Vyron agora. Verifique a conexão.');
      }
      return data!;
    },
    onSuccess: (data) => {
      void qc.invalidateQueries({ queryKey: ['ai_messages', data.conversation_id] });
      void qc.invalidateQueries({ queryKey: ['ai_conversation_latest'] });
      // A IA pode ter criado/alterado tarefas e eventos.
      void qc.invalidateQueries({ queryKey: ['tasks'] });
      void qc.invalidateQueries({ queryKey: ['events'] });
    },
  });
}

export const TOOL_LABELS: Record<string, string> = {
  vyron_get_context: 'contexto',
  planner_get_schedule: 'consultou a agenda',
  planner_list_tasks: 'consultou tarefas',
  planner_create_task: 'criou tarefa',
  planner_update_task: 'atualizou tarefa',
  planner_create_event: 'criou compromisso',
  habits_get_day: 'consultou hábitos',
  habits_log: 'registrou hábito',
};
