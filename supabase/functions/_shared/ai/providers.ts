// Provedores de IA com API no formato OpenAI (chat completions + tools).
// Ordem: Mistral (só se houver chave com plano ativo) → Groq (modelo principal) → Groq (modelo reserva).
// Só entram os provedores com chave configurada nos segredos das Edge Functions.

export type ChatMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: ToolCall[] }
  | { role: 'tool'; content: string; tool_call_id: string; name: string };
export type ToolCall = { id: string; type: 'function'; function: { name: string; arguments: string } };
export type ToolSpec = { type: 'function'; function: { name: string; description: string; parameters: Record<string, unknown> } };

export type Provider = { name: 'mistral' | 'groq'; url: string; model: string; key: string };
export type Completion = {
  provider: Provider['name'];
  model: string;
  message: { content: string | null; tool_calls?: ToolCall[] };
  usage: { prompt_tokens: number; completion_tokens: number };
};

export function configuredProviders(env: (k: string) => string | undefined = (k) => Deno.env.get(k)): Provider[] {
  const out: Provider[] = [];
  const mistral = env('MISTRAL_API_KEY');
  if (mistral) out.push({ name: 'mistral', url: 'https://api.mistral.ai/v1/chat/completions', model: env('AI_MISTRAL_MODEL') ?? 'mistral-small-latest', key: mistral });
  const groq = env('GROQ_API_KEY');
  if (groq) {
    const url = 'https://api.groq.com/openai/v1/chat/completions';
    const main = env('AI_GROQ_MODEL') ?? 'openai/gpt-oss-120b';
    // O limite gratuito do Groq é por modelo: um segundo modelo serve de reserva quando o primeiro esgota.
    const fallback = env('AI_GROQ_FALLBACK_MODEL') ?? 'llama-3.3-70b-versatile';
    out.push({ name: 'groq', url, model: main, key: groq });
    if (fallback && fallback !== main) out.push({ name: 'groq', url, model: fallback, key: groq });
  }
  return out;
}

export class ProviderError extends Error {
  constructor(public provider: string, public status: number, message: string) {
    super(message);
  }
}

/**
 * Tenta cada provedor em ordem. Cai para o próximo em cota esgotada (429), erro do servidor,
 * tempo esgotado ou recusa da requisição (ex. formato de ferramenta não aceito).
 */
export async function complete(
  providers: Provider[],
  messages: ChatMessage[],
  tools: ToolSpec[],
  fetchImpl: typeof fetch = fetch,
): Promise<Completion> {
  const errors: string[] = [];
  for (const p of providers) {
    try {
      const res = await fetchImpl(p.url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${p.key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: p.model,
          messages,
          ...(tools.length ? { tools, tool_choice: 'auto' } : {}),
          temperature: 0.3,
          max_tokens: 1500,
        }),
        signal: AbortSignal.timeout(45_000),
      });
      if (!res.ok) {
        const text = (await res.text()).slice(0, 300);
        throw new ProviderError(p.name, res.status, text);
      }
      const body = await res.json();
      const msg = body?.choices?.[0]?.message;
      if (!msg) throw new ProviderError(p.name, 502, 'resposta sem mensagem');
      return {
        provider: p.name,
        model: body.model ?? p.model,
        message: { content: msg.content ?? null, tool_calls: msg.tool_calls?.length ? msg.tool_calls : undefined },
        usage: { prompt_tokens: body.usage?.prompt_tokens ?? 0, completion_tokens: body.usage?.completion_tokens ?? 0 },
      };
    } catch (e) {
      const status = e instanceof ProviderError ? e.status : 0;
      errors.push(`${p.name}/${p.model}:${status || (e instanceof Error ? e.name : 'erro')}`);
      // Corpo de erro dos provedores não contém a chave; registramos um trecho curto para diagnóstico.
      const detail = e instanceof ProviderError ? e.message.slice(0, 200) : e instanceof Error ? e.message.slice(0, 200) : '';
      console.error(`ai provider ${p.name} falhou (${status || 'rede/tempo'}): ${detail}`);
    }
  }
  throw new ProviderError('todos', 503, errors.join(', ') || 'nenhum provedor configurado');
}

/** Mistral exige ids de chamada de ferramenta com 9 caracteres alfanuméricos; usamos isso para todos. */
export function newToolCallId(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const bytes = crypto.getRandomValues(new Uint8Array(9));
  return [...bytes].map((b) => chars[b % chars.length]).join('');
}
