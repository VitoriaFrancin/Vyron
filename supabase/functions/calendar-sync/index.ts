// Importa as agendas do Google Calendar (endereço secreto iCal) para calendar_events.
// Chamadas: pelo pg_cron (segredo do Vault) a cada hora, ou pelo app (sessão da própria usuária,
// nunca por cliente OAuth) com o botão "Sincronizar agora".
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';

import { createClient } from '@supabase/supabase-js';

import { isGoogleIcalUrl, parseIcal } from '../_shared/core/domain/planner/ical.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(SUPABASE_URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const MAX_BYTES = 5 * 1024 * 1024;
const KEEP_PAST_MS = 90 * 86_400_000;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

type Feed = { id: string; user_id: string; ical_url: string };

async function fetchIcs(url: string): Promise<string> {
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000), redirect: 'error' });
  if (!res.ok) throw new Error(res.status === 404 ? 'Endereço não encontrado (o Google pode ter redefinido o endereço secreto)' : `Google respondeu ${res.status}`);
  const len = Number(res.headers.get('content-length') ?? 0);
  if (len > MAX_BYTES) throw new Error('Agenda grande demais');
  const text = await res.text();
  if (text.length > MAX_BYTES) throw new Error('Agenda grande demais');
  if (!text.includes('BEGIN:VCALENDAR')) throw new Error('O endereço não devolveu uma agenda iCal');
  return text;
}

async function syncFeed(feed: Feed): Promise<{ events: number }> {
  if (!isGoogleIcalUrl(feed.ical_url)) throw new Error('Endereço não é do Google Calendar');
  const { data: profile } = await admin.from('profiles').select('timezone').eq('id', feed.user_id).single();
  const tz = profile?.timezone ?? 'America/Sao_Paulo';
  const cal = parseIcal(await fetchIcs(feed.ical_url), tz);
  const cutoff = Date.now() - KEEP_PAST_MS;
  const keep = cal.events.filter((e) => e.rrule || e.endsAt.getTime() >= cutoff);

  const { data: existing, error } = await admin.from('calendar_events').select('id, external_uid').eq('feed_id', feed.id);
  if (error) throw error;
  const idByUid = new Map((existing ?? []).map((r) => [r.external_uid as string, r.id as string]));

  for (const e of keep) {
    const row = {
      user_id: feed.user_id,
      feed_id: feed.id,
      external_uid: e.uid,
      title: e.title,
      notes: e.notes,
      location: e.location,
      starts_at: e.startsAt.toISOString(),
      ends_at: e.endsAt.toISOString(),
      all_day: e.allDay,
      timezone: e.timezone,
      rrule: e.rrule,
      deleted_at: null,
    };
    const id = idByUid.get(e.uid);
    if (id) {
      const { error: upErr } = await admin.from('calendar_events').update(row).eq('id', id);
      if (upErr) throw upErr;
    } else {
      const { data, error: insErr } = await admin.from('calendar_events').insert(row).select('id').single();
      if (insErr) throw insErr;
      idByUid.set(e.uid, data.id);
    }
  }

  // Eventos que sumiram do Google somem do Vyron.
  const keepUids = new Set(keep.map((e) => e.uid));
  const gone = (existing ?? []).filter((r) => !keepUids.has(r.external_uid)).map((r) => r.id);
  if (gone.length) await admin.from('calendar_events').delete().in('id', gone);

  // Exceções: recriadas a cada sincronização (EXDATE = cancelada; RECURRENCE-ID = movida/cancelada).
  const recurringIds = keep.filter((e) => e.rrule).map((e) => idByUid.get(e.uid)!);
  if (recurringIds.length) {
    await admin.from('event_exceptions').delete().in('event_id', recurringIds);
    const rows = new Map<string, Record<string, unknown>>();
    for (const e of keep) {
      if (!e.rrule) continue;
      for (const d of e.exdates) {
        rows.set(`${e.uid}|${d.getTime()}`, { user_id: feed.user_id, event_id: idByUid.get(e.uid), original_start: d.toISOString(), canceled: true });
      }
    }
    for (const o of cal.overrides) {
      const eventId = idByUid.get(o.uid);
      if (!eventId || !keep.find((e) => e.uid === o.uid)?.rrule) continue;
      rows.set(`${o.uid}|${o.originalStart.getTime()}`, {
        user_id: feed.user_id,
        event_id: eventId,
        original_start: o.originalStart.toISOString(),
        canceled: o.canceled,
        new_starts_at: o.canceled ? null : o.startsAt.toISOString(),
        new_ends_at: o.canceled ? null : o.endsAt.toISOString(),
      });
    }
    if (rows.size) {
      const { error: exErr } = await admin.from('event_exceptions').insert([...rows.values()]);
      if (exErr) throw exErr;
    }
  }
  return { events: keep.length };
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  let feeds: Feed[] = [];
  const cronToken = req.headers.get('x-cron-secret');
  if (cronToken) {
    const { data: ok } = await admin.rpc('verify_cron_secret', { token: cronToken });
    if (ok !== true) return json({ error: 'unauthorized' }, 401);
    const { data } = await admin.from('calendar_feeds').select('id, user_id, ical_url');
    feeds = (data ?? []) as Feed[];
  } else {
    const auth = req.headers.get('Authorization') ?? '';
    const userClient = createClient(SUPABASE_URL, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: auth } },
      auth: { persistSession: false },
    });
    const { data: u } = await userClient.auth.getUser();
    if (!u.user) return json({ error: 'unauthorized' }, 401);
    // RLS de calendar_feeds só deixa o próprio app (não um cliente OAuth) ver as agendas.
    const { data } = await userClient.from('calendar_feeds').select('id, user_id, ical_url');
    feeds = (data ?? []) as Feed[];
  }

  const results = [];
  for (const feed of feeds) {
    try {
      const r = await syncFeed(feed);
      await admin.from('calendar_feeds').update({ last_synced_at: new Date().toISOString(), last_error: null }).eq('id', feed.id);
      results.push({ feed: feed.id, ok: true, ...r });
    } catch (e) {
      const msg = (e instanceof Error ? e.message : String(e)).slice(0, 500);
      await admin.from('calendar_feeds').update({ last_error: msg }).eq('id', feed.id);
      results.push({ feed: feed.id, ok: false, error: msg });
    }
  }
  return json({ feeds: results });
});
