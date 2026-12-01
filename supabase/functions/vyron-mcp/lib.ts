// Utilitários das ferramentas do MCP: permissões por módulo, registro de chamadas e respostas.
import type { SupabaseClient } from '@supabase/supabase-js';

export type Ctx = { db: SupabaseClient; userId: string; timezone: string };
export type ToolResult = { content: { type: 'text'; text: string }[]; isError?: boolean };

export const ok = (data: unknown): ToolResult => ({ content: [{ type: 'text', text: JSON.stringify(data) }] });
export const fail = (message: string): ToolResult => ({ content: [{ type: 'text', text: message }], isError: true });

const MODULE_LABEL: Record<string, string> = { planner: 'Planner' };

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** A usuária liga/desliga no app (Vyron → Permissões). A IA não consegue alterar essa tabela. */
export async function hasPermission(ctx: Ctx, module: string, level: 'read' | 'write'): Promise<boolean> {
  const { data } = await ctx.db.from('ai_module_permissions').select('can_read, can_write').eq('module', module).maybeSingle();
  return level === 'read' ? Boolean(data?.can_read) : Boolean(data?.can_write);
}

/**
 * Envolve uma ferramenta: confere permissão, valida, executa e registra em ai_tool_calls.
 * O registro guarda só o hash da entrada (não o conteúdo).
 */
export function tool<I>(
  ctx: Ctx,
  name: string,
  perm: { module: string; level: 'read' | 'write' } | null,
  run: (input: I) => Promise<ToolResult>,
) {
  return async (input: I): Promise<ToolResult> => {
    const started = Date.now();
    let status: 'ok' | 'error' | 'denied' = 'ok';
    let error: string | null = null;
    let result: ToolResult;
    try {
      if (perm && !(await hasPermission(ctx, perm.module, perm.level))) {
        status = 'denied';
        result = fail(
          `Sem permissão para ${perm.level === 'read' ? 'ler' : 'alterar'} o ${MODULE_LABEL[perm.module] ?? perm.module}. ` +
            'A usuária pode liberar no app Vyron, aba Vyron → Permissões.',
        );
      } else {
        result = await run(input);
        if (result.isError) status = 'error';
      }
    } catch (e) {
      status = 'error';
      error = (e instanceof Error ? e.message : String(e)).slice(0, 500);
      result = fail('Erro ao executar a ferramenta. Nenhuma alteração foi confirmada.');
    }
    if (result.isError && !error) error = result.content[0]?.text.slice(0, 500) ?? null;
    await ctx.db.from('ai_tool_calls').insert({
      tool: name,
      input_hash: await sha256(JSON.stringify(input ?? {})),
      status,
      error,
      duration_ms: Date.now() - started,
    });
    return result;
  };
}
