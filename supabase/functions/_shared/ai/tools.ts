// Ferramentas do Vyron, definidas UMA vez e usadas por dois transportes:
// o conector MCP (Claude) e o chat do app (ai-chat). Validação, permissão por módulo e registro
// em ai_tool_calls acontecem aqui, iguais para os dois.
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

export type Ctx = { db: SupabaseClient; userId: string; timezone: string };
export type ToolResult = { content: { type: 'text'; text: string }[]; isError?: boolean };
export type Perm = { module: string; level: 'read' | 'write' } | null;

export type ToolDef<S extends z.ZodObject = z.ZodObject> = {
  name: string;
  title: string;
  description: string;
  input: S;
  perm: Perm;
  run: (ctx: Ctx, input: z.infer<S>) => Promise<ToolResult>;
};

export const defineTool = <S extends z.ZodObject>(def: ToolDef<S>) => def as unknown as ToolDef;

export const ok = (data: unknown): ToolResult => ({ content: [{ type: 'text', text: JSON.stringify(data) }] });
export const fail = (message: string): ToolResult => ({ content: [{ type: 'text', text: message }], isError: true });

const MODULE_LABEL: Record<string, string> = { planner: 'Planner', routines: 'módulo de Rotinas e hábitos' };

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** A usuária liga/desliga no app (Vyron → Permissões). A IA não consegue alterar essa tabela. */
export async function permissions(ctx: Ctx): Promise<Map<string, { can_read: boolean; can_write: boolean }>> {
  const { data } = await ctx.db.from('ai_module_permissions').select('module, can_read, can_write');
  return new Map((data ?? []).map((p) => [p.module as string, { can_read: p.can_read as boolean, can_write: p.can_write as boolean }]));
}

export function allowed(perms: Awaited<ReturnType<typeof permissions>>, perm: Perm): boolean {
  if (!perm) return true;
  const p = perms.get(perm.module);
  return perm.level === 'read' ? Boolean(p?.can_read) : Boolean(p?.can_write);
}

/**
 * Executa uma ferramenta: valida a entrada, confere a permissão, roda e registra.
 * O registro guarda só o hash da entrada (não o conteúdo). `source` diferencia MCP e chat.
 */
export async function executeTool(def: ToolDef, ctx: Ctx, rawInput: unknown): Promise<ToolResult> {
  const started = Date.now();
  let status: 'ok' | 'error' | 'denied' = 'ok';
  let error: string | null = null;
  let result: ToolResult;
  try {
    const parsed = def.input.safeParse(rawInput ?? {});
    if (!parsed.success) {
      status = 'error';
      result = fail(`Entrada inválida: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
    } else if (def.perm && !allowed(await permissions(ctx), def.perm)) {
      status = 'denied';
      result = fail(
        `Sem permissão para ${def.perm.level === 'read' ? 'ler' : 'alterar'} o ${MODULE_LABEL[def.perm.module] ?? def.perm.module}. ` +
          'A usuária pode liberar no app Vyron, aba Vyron → Permissões.',
      );
    } else {
      result = await def.run(ctx, parsed.data);
      if (result.isError) status = 'error';
    }
  } catch (e) {
    status = 'error';
    error = (e instanceof Error ? e.message : String(e)).slice(0, 500);
    result = fail('Erro ao executar a ferramenta. Nenhuma alteração foi confirmada.');
  }
  if (result.isError && !error) error = result.content[0]?.text.slice(0, 500) ?? null;
  await ctx.db.from('ai_tool_calls').insert({
    tool: def.name,
    input_hash: await sha256(JSON.stringify(rawInput ?? {})),
    status,
    error,
    duration_ms: Date.now() - started,
  });
  return result;
}
