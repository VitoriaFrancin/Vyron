// Chat do Vyron dentro do app. Só a sessão do próprio app (sem client_id) pode usar.
// POST { conversation_id?: uuid, message: string } → { conversation_id, reply, tools_used, provider }
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';

import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { runTurn, systemPrompt } from '../_shared/ai/chat.ts';
import { allowed, type Ctx, permissions } from '../_shared/ai/index.ts';
import { type ChatMessage, configuredProviders, ProviderError } from '../_shared/ai/providers.ts';
import { civilToIso, formatLongDate, today, toLocal } from '../_shared/core/index.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const DAILY_LIMIT = Number(Deno.env.get('AI_DAILY_REQUEST_LIMIT') ?? 300);
const HISTORY = 30;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const bodySchema = z.object({ conversation_id: z.uuid().optional(), message: z.string().trim().min(1).max(4000) });

function decodeClaims(token: string): Record<string, unknown> {
  try {
    const part = token.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(part.padEnd(part.length + ((4 - (part.length % 4)) % 4), '=')));
  } catch {
    return {};
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
  if (decodeClaims(token).client_id) return json({ error: 'forbidden', message: 'O chat é exclusivo do app Vyron.' }, 403);
  const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } });
  const { data: u } = await db.auth.getUser(token);
  if (!u.user) return json({ error: 'unauthorized' }, 401);

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: 'invalid_request' }, 400);
  const { message } = parsed.data;

  const providers = configuredProviders();
  if (!providers.length) return json({ error: 'not_configured', message: 'Nenhum provedor de IA configurado no servidor.' }, 503);

  const { data: profile } = await db.from('profiles').select('display_name, timezone').single();
  const tz = profile?.timezone ?? 'America/Sao_Paulo';
  const now = new Date();
  const todayIso = civilToIso(today(tz, now));

  // Limite diário (protege a cota gratuita e evita laços acidentais).
  const { data: usageRows } = await db.from('ai_usage').select('provider, requests, prompt_tokens, completion_tokens').eq('day', todayIso);
  const used = (usageRows ?? []).reduce((s, r) => s + r.requests, 0);
  if (used >= DAILY_LIMIT) return json({ error: 'daily_limit', message: 'Limite diário de mensagens atingido. Volta amanhã.' }, 429);

  // Conversa
  let conversationId = parsed.data.conversation_id;
  if (conversationId) {
    const { data: conv } = await db.from('ai_conversations').select('id').eq('id', conversationId).maybeSingle();
    if (!conv) return json({ error: 'not_found' }, 404);
  } else {
    const { data: conv, error } = await db.from('ai_conversations').insert({ title: message.slice(0, 80) }).select('id').single();
    if (error) return json({ error: 'db_error' }, 500);
    conversationId = conv.id;
  }

  const { data: rows } = await db
    .from('ai_messages')
    .select('role, content, tool_calls, tool_call_id, tool_name')
    .eq('conversation_id', conversationId)
    .order('id', { ascending: false })
    .limit(HISTORY);
  const history: ChatMessage[] = (rows ?? []).reverse().map((r) =>
    r.role === 'tool'
      ? { role: 'tool', content: r.content, tool_call_id: r.tool_call_id!, name: r.tool_name ?? '' }
      : r.role === 'assistant'
        ? { role: 'assistant', content: r.content, ...(r.tool_calls ? { tool_calls: r.tool_calls } : {}) }
        : { role: 'user', content: r.content },
  );
  // O corte do histórico não pode começar no meio de uma chamada de ferramenta.
  while (history.length && (history[0]!.role === 'tool' || (history[0]!.role === 'assistant' && 'tool_calls' in history[0]!))) history.shift();
  history.push({ role: 'user', content: message });
  await db.from('ai_messages').insert({ conversation_id: conversationId, role: 'user', content: message });

  const ctx: Ctx = { db, userId: u.user.id, timezone: tz };
  const perms = await permissions(ctx);
  const l = toLocal(now, tz);
  const system = systemPrompt({
    name: profile?.display_name ?? null,
    timezone: tz,
    todayLabel: formatLongDate(now, tz),
    todayIso,
    nowLocal: `${String(l.hour).padStart(2, '0')}:${String(l.minute).padStart(2, '0')}`,
    modules: [
      ['planner', 'Planner'],
      ['routines', 'Rotinas e hábitos'],
    ]
      .filter(([m]) => allowed(perms, { module: m!, level: 'read' }))
      .map(([m, label]) => `${label} (${allowed(perms, { module: m!, level: 'write' }) ? 'ler e alterar' : 'só leitura'})`),
  });

  let turn;
  try {
    turn = await runTurn(ctx, providers, history, system);
  } catch (e) {
    console.error('ai-chat', e instanceof ProviderError ? `${e.provider} ${e.status} ${e.message}` : e);
    return json({ conversation_id: conversationId, error: 'ai_unavailable', message: 'Os serviços de IA não responderam agora. Tente de novo em instantes.' }, 503);
  }

  await db.from('ai_messages').insert(
    turn.newMessages.map((m) => ({
      conversation_id: conversationId,
      role: m.role,
      content: m.content ?? '',
      tool_calls: m.role === 'assistant' && m.tool_calls ? m.tool_calls : null,
      tool_call_id: m.role === 'tool' ? m.tool_call_id : null,
      tool_name: m.role === 'tool' ? m.name : null,
      provider: 'provider' in m ? (m.provider ?? null) : null,
      model: 'model' in m ? (m.model ?? null) : null,
    })),
  );
  for (const [provider, u2] of turn.usage) {
    const prev = (usageRows ?? []).find((r) => r.provider === provider);
    await db.from('ai_usage').upsert(
      {
        day: todayIso,
        provider,
        requests: (prev?.requests ?? 0) + u2.requests,
        prompt_tokens: (prev?.prompt_tokens ?? 0) + u2.prompt_tokens,
        completion_tokens: (prev?.completion_tokens ?? 0) + u2.completion_tokens,
      },
      { onConflict: 'user_id,day,provider' },
    );
  }
  await db.from('ai_conversations').update({ updated_at: now.toISOString() }).eq('id', conversationId);

  return json({ conversation_id: conversationId, reply: turn.reply, tools_used: turn.toolsUsed, provider: turn.provider });
});
