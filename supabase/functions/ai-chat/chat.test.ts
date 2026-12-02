// Testes do ciclo de conversa com provedores simulados (sem rede).
import { runTurn, toolSpecs } from '../_shared/ai/chat.ts';
import { ALL_TOOLS, type Ctx } from '../_shared/ai/index.ts';
import { configuredProviders, type Provider } from '../_shared/ai/providers.ts';

const providers: Provider[] = [
  { name: 'mistral', url: 'https://mistral.test', model: 'm', key: 'k1' },
  { name: 'groq', url: 'https://groq.test', model: 'g', key: 'k2' },
];
const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
const assistant = (message: unknown) => ok({ model: 'x', choices: [{ message }], usage: { prompt_tokens: 10, completion_tokens: 5 } });

function fakeCtx(perms: { module: string; can_read: boolean; can_write: boolean }[], inserted: { table: string; row: unknown }[]): Ctx {
  const from = (table: string) => {
    const c: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'is', 'in', 'lt', 'lte', 'or', 'order', 'limit', 'ilike']) c[m] = () => c;
    c.then = (r: (v: unknown) => void) => r({ data: table === 'ai_module_permissions' ? perms : [], error: null });
    c.maybeSingle = async () => ({ data: null, error: null });
    c.single = async () => ({ data: { id: '00000000-0000-4000-8000-000000000001', title: 'Ligar para o banco', display_name: null }, error: null });
    c.insert = (row: unknown) => {
      inserted.push({ table, row });
      const r: Record<string, unknown> = { select: () => r, single: async () => ({ data: { id: '00000000-0000-4000-8000-000000000009', ...(row as object) }, error: null }) };
      r.then = (res: (v: unknown) => void) => res({ error: null });
      return r;
    };
    return c;
  };
  return { db: { from } as never, userId: 'u', timezone: 'America/Sao_Paulo' };
}

Deno.test('esquemas das ferramentas viram JSON Schema sem $schema', () => {
  const specs = toolSpecs(ALL_TOOLS);
  const create = specs.find((s) => s.function.name === 'planner_create_task')!;
  if ('$schema' in create.function.parameters) throw new Error('$schema não removido');
  if (!(create.function.parameters.required as string[]).includes('title')) throw new Error('title deveria ser obrigatório');
});

Deno.test('cai para o Groq quando o Mistral responde 429 e executa ferramenta permitida', async () => {
  const inserted: { table: string; row: unknown }[] = [];
  const ctx = fakeCtx([{ module: 'planner', can_read: true, can_write: true }], inserted);
  const calls: string[] = [];
  let groqRound = 0;
  const fakeFetch = (async (url: string, init: RequestInit) => {
    calls.push(url);
    if (url.includes('mistral')) return new Response('rate limited', { status: 429 });
    const body = JSON.parse(init.body as string);
    if (!body.tools.some((t: { function: { name: string } }) => t.function.name === 'planner_create_task')) throw new Error('ferramenta de escrita deveria estar disponível');
    groqRound++;
    if (groqRound === 1) {
      return assistant({
        content: null,
        tool_calls: [{ id: 'call_abc_LONG_ID', type: 'function', function: { name: 'planner_create_task', arguments: '{"title":"Ligar para o banco","due_date":"2026-12-03"}' } }],
      });
    }
    const toolMsg = body.messages.find((m: { role: string }) => m.role === 'tool');
    if (!/^[A-Za-z0-9]{9}$/.test(toolMsg.tool_call_id)) throw new Error(`id não normalizado: ${toolMsg.tool_call_id}`);
    return assistant({ content: 'Criei a tarefa "Ligar para o banco" para quinta.' });
  }) as typeof fetch;

  const turn = await runTurn(ctx, providers, [{ role: 'user', content: 'crie uma tarefa' }], 'sys', fakeFetch);
  if (turn.provider !== 'groq') throw new Error(`provedor esperado groq, veio ${turn.provider}`);
  if (turn.toolsUsed.join() !== 'planner_create_task') throw new Error(`ferramentas: ${turn.toolsUsed}`);
  if (!inserted.some((i) => i.table === 'tasks')) throw new Error('tarefa não foi criada');
  if (!inserted.some((i) => i.table === 'ai_tool_calls')) throw new Error('chamada não registrada');
  if (turn.newMessages.length !== 3) throw new Error(`mensagens novas: ${turn.newMessages.length}`);
  if (calls.filter((c) => c.includes('mistral')).length !== 2) throw new Error('deveria tentar o Mistral a cada rodada');
});

Deno.test('sem permissão: nenhuma ferramenta do Planner é oferecida ao modelo', async () => {
  const ctx = fakeCtx([], []);
  const fakeFetch = (async (_url: string, init: RequestInit) => {
    const names = (JSON.parse(init.body as string).tools ?? []).map((t: { function: { name: string } }) => t.function.name);
    if (names.some((n: string) => n.startsWith('planner_'))) throw new Error(`ofereceu ${names}`);
    return assistant({ content: 'Libere o Planner em Vyron → Permissões.' });
  }) as typeof fetch;
  const turn = await runTurn(ctx, providers, [{ role: 'user', content: 'minha agenda?' }], 'sys', fakeFetch);
  if (!turn.reply.includes('Permissões')) throw new Error(turn.reply);
});

Deno.test('ferramenta que o modelo inventa ou sem permissão de escrita não executa', async () => {
  const inserted: { table: string; row: unknown }[] = [];
  const ctx = fakeCtx([{ module: 'planner', can_read: true, can_write: false }], inserted);
  let round = 0;
  const fakeFetch = (async () => {
    round++;
    if (round === 1) {
      return assistant({ content: null, tool_calls: [{ id: 'a', type: 'function', function: { name: 'planner_create_task', arguments: '{"title":"x"}' } }] });
    }
    return assistant({ content: 'ok' });
  }) as typeof fetch;
  await runTurn(ctx, providers, [{ role: 'user', content: 'x' }], 'sys', fakeFetch);
  if (inserted.some((i) => i.table === 'tasks')) throw new Error('não deveria criar tarefa sem permissão de escrita');
});

Deno.test('todos os provedores fora do ar → erro', async () => {
  const fakeFetch = (async () => new Response('down', { status: 503 })) as typeof fetch;
  let failed = false;
  try {
    await runTurn(fakeCtx([], []), providers, [{ role: 'user', content: 'oi' }], 'sys', fakeFetch);
  } catch {
    failed = true;
  }
  if (!failed) throw new Error('deveria falhar');
});

Deno.test('configuredProviders: sem Mistral, usa dois modelos do Groq em sequência', () => {
  const env: Record<string, string> = { GROQ_API_KEY: 'k' };
  const list = configuredProviders((k) => env[k]);
  if (list.length !== 2) throw new Error(`esperado 2, veio ${list.length}`);
  if (list[0].model !== 'openai/gpt-oss-120b' || list[1].model !== 'llama-3.3-70b-versatile') throw new Error('ordem de modelos errada');
  if (list.some((p) => p.name !== 'groq')) throw new Error('provedor inesperado');
});
