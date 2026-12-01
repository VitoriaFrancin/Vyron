// Envia uma notificação de teste para os aparelhos da própria usuária (botão no Perfil).
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';

import { createClient } from '@supabase/supabase-js';

import { sendPush } from '../_shared/fcm/fcm.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  // Cliente com o token da usuária: a RLS garante que só os aparelhos dela são lidos.
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  });
  const { data: user } = await supabase.auth.getUser();
  if (!user.user) return json({ error: 'unauthorized' }, 401);

  const { data: devices, error } = await supabase.from('push_tokens').select('token');
  if (error) return json({ error: 'db_error' }, 500);
  if (!devices.length) return json({ sent: 0, failed: 0 });

  try {
    const results = await sendPush(
      devices.map((d) => d.token),
      { title: 'Vyron', body: 'Notificações funcionando. Confirmações da IA chegarão assim.', channelId: 'confirmacoes' },
    );
    const dead = results.filter((r) => r.unregistered).map((r) => r.token);
    if (dead.length) await supabase.from('push_tokens').delete().in('token', dead);
    await supabase.from('audit_logs').insert({ action: 'push_test', metadata: { sent: results.filter((r) => r.ok).length } });
    return json({ sent: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length });
  } catch (e) {
    console.error('push-test', e instanceof Error ? e.message : e);
    return json({ error: 'push_not_configured' }, 503);
  }
});
