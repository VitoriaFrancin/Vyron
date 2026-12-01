// Servidor MCP do Vyron (Fase 0 — spike). O Claude se conecta aqui como "conector personalizado".
//
// Autenticação: OAuth 2.1 do Supabase Auth. Sem token válido, respondemos 401 com o endereço dos
// metadados (RFC 9728); o Claude descobre o servidor de autorização, o usuário faz login na página
// /oauth/consent do app e autoriza. Cada ferramenta roda com o token do PRÓPRIO usuário, então a
// RLS do banco vale também para a IA. verify_jwt fica desligado no deploy porque esta função
// precisa responder sem token (metadados e 401) e valida o token ela mesma.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { createClient, type User } from '@supabase/supabase-js';
import { Hono } from 'hono';
import { z } from 'zod';

import { formatBRL, parseBRL, splitInstallments } from '../_shared/core/index.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const RESOURCE = `${SUPABASE_URL}/functions/v1/vyron-mcp`;
const METADATA_URL = `${RESOURCE}/.well-known/oauth-protected-resource`;

function buildServer(user: User) {
  const server = new McpServer({ name: 'vyron', version: '0.0.1' });

  server.registerTool(
    'vyron_whoami',
    {
      title: 'Quem sou eu no Vyron',
      description: 'Retorna a conta do Vyron conectada a esta conversa. Use para confirmar que o conector está funcionando.',
      inputSchema: {},
    },
    () => ({ content: [{ type: 'text', text: JSON.stringify({ user_id: user.id, email: user.email }) }] }),
  );

  server.registerTool(
    'finance_simulate_installments',
    {
      title: 'Simular parcelamento',
      description:
        'Divide um valor em parcelas, como o Vyron fará nas compras parceladas do cartão. Não grava nada. ' +
        'O valor deve estar no formato brasileiro, ex.: "1.234,56".',
      inputSchema: {
        total: z.string().describe('Valor total em reais, formato brasileiro, ex.: "1.234,56"'),
        parcelas: z.number().int().min(1).max(72).describe('Número de parcelas (1 a 72)'),
      },
    },
    ({ total, parcelas }) => {
      const cents = parseBRL(total);
      if (cents === null) {
        return { isError: true, content: [{ type: 'text', text: `Valor inválido: "${total}". Use o formato 1.234,56.` }] };
      }
      const parts = splitInstallments(cents, parcelas).map(formatBRL);
      return { content: [{ type: 'text', text: JSON.stringify({ total: formatBRL(cents), parcelas: parts }) }] };
    },
  );

  return server;
}

async function authenticate(req: Request): Promise<User | null> {
  const header = req.headers.get('Authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return null;
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false },
  });
  const { data, error } = await supabase.auth.getUser(token);
  return error ? null : data.user;
}

const app = new Hono().basePath('/vyron-mcp');

app.get('/.well-known/oauth-protected-resource', (c) =>
  c.json({
    resource: RESOURCE,
    authorization_servers: [`${SUPABASE_URL}/auth/v1`],
    bearer_methods_supported: ['header'],
    resource_name: 'Vyron',
  }),
);

app.all('*', async (c) => {
  const user = await authenticate(c.req.raw);
  if (!user) {
    return c.json({ error: 'unauthorized' }, 401, {
      'WWW-Authenticate': `Bearer resource_metadata="${METADATA_URL}"`,
    });
  }
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  await buildServer(user).connect(transport);
  return transport.handleRequest(c.req.raw);
});

Deno.serve(app.fetch);
