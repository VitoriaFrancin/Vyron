// Botões "Tomei" / "Pular" da notificação de remédio. Roda sem sessão (o app pode estar fechado):
// a autorização é o token aleatório daquela dose, enviado só na notificação; o banco guarda apenas o hash.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';

import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const input = z.object({ dose_id: z.uuid(), token: z.string().min(20).max(100), action: z.enum(['taken', 'skipped']) });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: 'invalid' }, 400);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(parsed.data.token)));
  const hash = [...digest].map((b) => b.toString(16).padStart(2, '0')).join('');
  const { data, error } = await admin.rpc('mark_dose_by_token', { p_dose_id: parsed.data.dose_id, p_token_hash: hash, p_status: parsed.data.action });
  if (error) return json({ error: 'db' }, 500);
  return data === true ? json({ ok: true }) : json({ error: 'expired_or_invalid' }, 409);
});
