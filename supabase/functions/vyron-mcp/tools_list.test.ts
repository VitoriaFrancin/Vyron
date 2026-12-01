// Teste local: as ferramentas do Planner se registram e expõem JSON Schema válido para o Claude.
// Rodar: npx deno test --config deno.json --allow-env vyron-mcp/tools_list.test.ts
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import { ALL_TOOLS, type Ctx, executeTool } from '../_shared/ai/index.ts';

// Banco falso: sem permissão para nada (a ferramenta deve recusar sem tocar em dados).
const fakeDb = {
  from: (table: string) => {
    const chain: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'is', 'in', 'lt', 'lte', 'or', 'order', 'limit', 'ilike']) chain[m] = () => chain;
    chain.maybeSingle = async () => ({ data: null, error: null });
    chain.then = (resolve: (v: unknown) => void) => resolve({ data: [], error: null });
    chain.insert = async (row: unknown) => {
      if (table === 'ai_tool_calls') calls.push(row);
      return { error: null };
    };
    return chain;
  },
};
const calls: unknown[] = [];

Deno.test('ferramentas do Planner: listagem e recusa sem permissão', async () => {
  const server = new McpServer({ name: 'vyron', version: 'test' });
  const ctx = { db: fakeDb as never, userId: 'u', timezone: 'America/Sao_Paulo' } as Ctx;
  for (const def of ALL_TOOLS) {
    server.registerTool(def.name, { title: def.title, description: def.description, inputSchema: def.input.shape }, (i: unknown) => executeTool(def, ctx, i));
  }
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(a);
  const client = new Client({ name: 'teste', version: '1' });
  await client.connect(b);

  const { tools } = await client.listTools();
  const names = tools.map((t) => t.name).sort();
  if (names.join() !== 'habits_get_day,habits_log,planner_create_event,planner_create_task,planner_get_schedule,planner_list_tasks,planner_update_task,vyron_get_context') {
    throw new Error(`ferramentas inesperadas: ${names}`);
  }
  const create = tools.find((t) => t.name === 'planner_create_task')!;
  const props = Object.keys((create.inputSchema as { properties: object }).properties).sort();
  if (props.join() !== 'due_date,due_time,notes,priority,project_name,title') throw new Error(`schema: ${props}`);

  const res = await client.callTool({ name: 'planner_create_task', arguments: { title: 'Teste' } });
  const text = (res.content as { text: string }[])[0]!.text;
  if (!res.isError || !text.includes('Sem permissão')) throw new Error(`esperava recusa por permissão: ${text}`);
  if ((calls[0] as { status: string }).status !== 'denied') throw new Error('chamada negada não foi registrada');

  const bad = await client.callTool({ name: 'planner_update_task', arguments: { task_id: 'não-é-uuid' } });
  if (!bad.isError) throw new Error('id inválido deveria ser recusado pela validação');
  await client.close();
});
