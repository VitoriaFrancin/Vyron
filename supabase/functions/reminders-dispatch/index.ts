// Envia os lembretes vencidos (chamada pelo pg_cron a cada minuto).
// Autenticação: header x-cron-secret conferido contra o Vault (public.verify_cron_secret).
// Usa a service_role só aqui, no servidor; nunca no app nem nas ferramentas da IA.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';

import { createClient } from '@supabase/supabase-js';

import { weekdaysToRRule } from '../_shared/core/domain/habits/habits.ts';
import { nextOccurrenceStart, reminderAt } from '../_shared/core/domain/planner/reminders.ts';
import { civilToIso, fromLocal, toLocal, today } from '../_shared/core/domain/planner/time.ts';
import { doseSlots, formatUnits, needsRefill, stockDaysLeft } from '../_shared/core/domain/health/medications.ts';
import { sendDataPush, sendPush } from '../_shared/fcm/fcm.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const hhmm = (d: Date, tz: string) => {
  const l = toLocal(d, tz);
  return `${String(l.hour).padStart(2, '0')}:${String(l.minute).padStart(2, '0')}`;
};

type Reminder = {
  id: string;
  user_id: string;
  task_id: string | null;
  event_id: string | null;
  habit_id: string | null;
  routine_id: string | null;
  workout_id: string | null;
  remind_at: string;
  offset_minutes: number;
};

/** Próximo lembrete de algo que se repete nos dias da semana, num horário local fixo. */
async function scheduleWeekly(r: Reminder, target: { habit_id?: string; routine_id?: string; workout_id?: string }, time: string, weekdays: number[] | null, tz: string, after: Date) {
  const [h, m] = time.split(':').map(Number);
  const start = fromLocal({ ...today(tz, after), hour: h ?? 0, minute: m ?? 0, second: 0 }, tz);
  const next = nextOccurrenceStart({ startsAt: start, endsAt: start, timezone: tz, rrule: weekdaysToRRule(weekdays) }, 0, after);
  if (next) await admin.from('reminders').insert({ user_id: r.user_id, ...target, offset_minutes: 0, remind_at: next.toISOString() });
}

// --- Remédios ------------------------------------------------------------------------------------

type Med = {
  id: string;
  user_id: string;
  name: string;
  dose: string;
  units_per_dose: number;
  times: string[];
  weekdays: number[] | null;
  start_date: string;
  end_date: string | null;
  stock_units: number | null;
  refill_days: number;
  refill_alerted_on: string | null;
};

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
async function sha256Hex(text: string) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return [...d].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Gera um token novo para a dose, guarda só o hash e envia a notificação com Tomei/Pular. */
async function notifyDose(doseId: string, med: Med, scheduledAt: Date, tz: string, tokens: string[], again: boolean) {
  const token = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const patch = again ? { renotified_at: new Date().toISOString() } : { notified_at: new Date().toISOString() };
  await admin.from('medication_doses').update({ ...patch, action_token_hash: await sha256Hex(token) }).eq('id', doseId);
  if (!tokens.length) return;
  const results = await sendDataPush(tokens, {
    title: again ? `Ainda não marcado: ${med.name}` : `Hora do remédio: ${med.name}`,
    message: `${med.dose} · ${hhmm(scheduledAt, tz)}`,
    channelId: 'remedios',
    categoryId: 'dose',
    tag: `dose-${doseId}`,
    data: { type: 'dose', doseId, token, medicationId: med.id },
  });
  const dead = results.filter((x) => x.unregistered).map((x) => x.token);
  if (dead.length) await admin.from('push_tokens').delete().eq('user_id', med.user_id).in('token', dead);
}

async function processDoses(now: Date) {
  const { data: meds, error } = await admin
    .from('medications')
    .select('id, user_id, name, dose, units_per_dose, times, weekdays, start_date, end_date, stock_units, refill_days, refill_alerted_on')
    .is('archived_at', null);
  if (error || !meds?.length) return { notified: 0 };
  const users = [...new Set(meds.map((m) => m.user_id as string))];
  const [{ data: profiles }, { data: devices }] = await Promise.all([
    admin.from('profiles').select('id, timezone').in('id', users),
    admin.from('push_tokens').select('user_id, token').in('user_id', users),
  ]);
  const tzOf = (u: string) => profiles?.find((p) => p.id === u)?.timezone ?? 'America/Sao_Paulo';
  const tokensOf = (u: string) => (devices ?? []).filter((d) => d.user_id === u).map((d) => d.token as string);
  let notified = 0;

  for (const raw of meds) {
    const med: Med = { ...(raw as Med), units_per_dose: Number(raw.units_per_dose), stock_units: raw.stock_units === null ? null : Number(raw.stock_units) };
    const tz = tzOf(med.user_id);
    // Doses dos últimos 15 min ainda sem linha: cria e avisa. Se a usuária já marcou antes, a linha existe e não avisa.
    for (const slot of doseSlots(med, new Date(now.getTime() - 15 * 60_000), now, tz)) {
      const { data: created } = await admin
        .from('medication_doses')
        .upsert({ user_id: med.user_id, medication_id: med.id, scheduled_at: slot.scheduledAt.toISOString(), status: 'pending' }, {
          onConflict: 'medication_id,scheduled_at',
          ignoreDuplicates: true,
        })
        .select('id');
      if (!created?.length) continue;
      try {
        await notifyDose(created[0]!.id, med, slot.scheduledAt, tz, tokensOf(med.user_id), false);
        notified++;
      } catch (e) {
        console.error('dose push', e instanceof Error ? e.message : e);
      }
    }
    // Aviso de recompra: uma vez por dia, às 9h locais.
    const today = civilToIso(toLocal(now, tz));
    if (toLocal(now, tz).hour === 9 && med.refill_alerted_on !== today && needsRefill(med, toLocal(now, tz))) {
      await admin.from('medications').update({ refill_alerted_on: today }).eq('id', med.id);
      const tokens = tokensOf(med.user_id);
      const left = stockDaysLeft(med) ?? 0;
      if (tokens.length) {
        try {
          await sendPush(tokens, {
            title: `Repor ${med.name}`,
            body: `Restam ${formatUnits(med.stock_units ?? 0)} — dá para ~${left} dia${left === 1 ? '' : 's'}.`,
            channelId: 'remedios',
            data: { type: 'medication', id: med.id },
          });
        } catch (e) {
          console.error('refill push', e instanceof Error ? e.message : e);
        }
      }
    }
  }

  // Reaviso: 30 min depois, se ainda não marcou (uma vez só).
  const { data: late } = await admin
    .from('medication_doses')
    .select('id, user_id, medication_id, scheduled_at')
    .eq('status', 'pending')
    .is('renotified_at', null)
    .not('notified_at', 'is', null)
    .lte('notified_at', new Date(now.getTime() - 30 * 60_000).toISOString())
    .gte('notified_at', new Date(now.getTime() - 6 * 3600_000).toISOString())
    .limit(50);
  for (const d of late ?? []) {
    const raw = meds.find((m) => m.id === d.medication_id);
    if (!raw) continue;
    try {
      await notifyDose(d.id, raw as Med, new Date(d.scheduled_at), tzOf(d.user_id), tokensOf(d.user_id), true);
    } catch (e) {
      console.error('dose re-push', e instanceof Error ? e.message : e);
    }
  }
  return { notified };
}

Deno.serve(async (req) => {
  const token = req.headers.get('x-cron-secret') ?? '';
  const { data: ok } = await admin.rpc('verify_cron_secret', { token });
  if (ok !== true) return json({ error: 'unauthorized' }, 401);

  const now = new Date();
  let doses = { notified: 0 };
  try {
    doses = await processDoses(now);
  } catch (e) {
    console.error('reminders-dispatch: remédios', e instanceof Error ? e.message : e);
  }
  const stale = new Date(now.getTime() - 6 * 3600_000).toISOString();
  // Lembretes atrasados demais (servidor fora do ar, por exemplo) não são enviados de surpresa depois.
  await admin.from('reminders').update({ sent_at: now.toISOString() }).is('sent_at', null).lt('remind_at', stale);

  const { data: due, error } = await admin
    .from('reminders')
    .select('id, user_id, task_id, event_id, habit_id, routine_id, workout_id, remind_at, offset_minutes')
    .is('sent_at', null)
    .lte('remind_at', now.toISOString())
    .limit(100);
  if (error) return json({ error: 'db_error' }, 500);

  let sent = 0;
  for (const r of due as Reminder[]) {
    // Reivindica o lembrete antes de enviar: nunca manda duas vezes, mesmo com execuções sobrepostas.
    const { data: claimed } = await admin.from('reminders').update({ sent_at: now.toISOString() }).eq('id', r.id).is('sent_at', null).select('id');
    if (!claimed?.length) continue;

    const { data: profile } = await admin.from('profiles').select('timezone').eq('id', r.user_id).single();
    const tz = profile?.timezone ?? 'America/Sao_Paulo';
    let title: string | null = null;
    let body = '';
    let data: Record<string, string> = {};

    if (r.task_id) {
      const { data: t } = await admin.from('tasks').select('title, status, due_time, deleted_at').eq('id', r.task_id).single();
      if (t && !t.deleted_at && (t.status === 'todo' || t.status === 'doing')) {
        title = t.title;
        body = t.due_time ? `Tarefa para ${t.due_time.slice(0, 5)}` : 'Tarefa para hoje';
        data = { type: 'task', id: r.task_id };
      }
    } else if (r.event_id) {
      const { data: e } = await admin
        .from('calendar_events')
        .select('id, title, location, starts_at, ends_at, timezone, rrule, all_day, deleted_at')
        .eq('id', r.event_id)
        .single();
      if (e && !e.deleted_at) {
        const start = new Date(new Date(r.remind_at).getTime() + r.offset_minutes * 60_000);
        title = e.title;
        body = e.all_day ? 'Hoje' : `Começa às ${hhmm(start, tz)}${e.location ? ` · ${e.location}` : ''}`;
        data = { type: 'event', id: e.id };
        if (e.rrule) {
          // Agenda o lembrete da próxima ocorrência (respeitando ocorrências canceladas).
          const { data: ex } = await admin.from('event_exceptions').select('original_start, canceled').eq('event_id', e.id).eq('canceled', true);
          const canceled = new Set((ex ?? []).map((x) => new Date(x.original_start).getTime()));
          let after = now;
          for (let i = 0; i < 50; i++) {
            const next = nextOccurrenceStart(
              { startsAt: new Date(e.starts_at), endsAt: new Date(e.ends_at), timezone: e.timezone, rrule: e.rrule },
              r.offset_minutes,
              after,
            );
            if (!next) break;
            if (!canceled.has(next.getTime())) {
              await admin.from('reminders').insert({
                user_id: r.user_id,
                event_id: e.id,
                offset_minutes: r.offset_minutes,
                remind_at: reminderAt(next, r.offset_minutes).toISOString(),
              });
              break;
            }
            after = reminderAt(next, r.offset_minutes);
          }
        }
      }
    } else if (r.habit_id) {
      const { data: h } = await admin.from('habits').select('id, name, kind, target, unit, weekdays, reminder_time, archived_at').eq('id', r.habit_id).single();
      if (h && !h.archived_at && h.reminder_time) {
        await scheduleWeekly(r, { habit_id: h.id }, h.reminder_time.slice(0, 5), h.weekdays, tz, now);
        const { data: log } = await admin.from('habit_logs').select('value').eq('habit_id', h.id).eq('local_date', civilToIso(today(tz, now))).maybeSingle();
        if (Number(log?.value ?? 0) < Number(h.target)) {
          title = h.name;
          body = h.kind === 'quantity' ? `Meta de hoje: ${Number(h.target)} ${h.unit} (feito: ${Number(log?.value ?? 0)})` : 'Lembrete do seu hábito';
          data = { type: 'habit', id: h.id };
        }
      }
    } else if (r.routine_id) {
      const { data: rt } = await admin.from('routines').select('id, name, weekdays, start_time, reminder, archived_at, routine_items(id)').eq('id', r.routine_id).single();
      if (rt && !rt.archived_at && rt.reminder && rt.start_time) {
        await scheduleWeekly(r, { routine_id: rt.id }, rt.start_time.slice(0, 5), rt.weekdays, tz, now);
        const n = (rt.routine_items ?? []).length;
        title = `Rotina: ${rt.name}`;
        body = n ? `Hora de começar · ${n} passo${n === 1 ? '' : 's'}` : 'Hora de começar';
        data = { type: 'routine', id: rt.id };
      }
    } else if (r.workout_id) {
      const { data: w } = await admin.from('workout_templates').select('id, name, weekdays, reminder_time, archived_at').eq('id', r.workout_id).single();
      if (w && !w.archived_at && w.reminder_time && w.weekdays?.length) {
        await scheduleWeekly(r, { workout_id: w.id }, w.reminder_time.slice(0, 5), w.weekdays, tz, now);
        const { count } = await admin
          .from('workout_sessions')
          .select('id', { count: 'exact', head: true })
          .eq('template_id', w.id)
          .eq('local_date', civilToIso(today(tz, now)))
          .not('finished_at', 'is', null);
        if (!count) {
          const { count: n } = await admin.from('workout_template_exercises').select('id', { count: 'exact', head: true }).eq('template_id', w.id);
          title = `Treino: ${w.name}`;
          body = n ? `${n} exercício${n === 1 ? '' : 's'} · bora?` : 'Hora de treinar';
          data = { type: 'workout', id: w.id };
        }
      }
    }
    if (!title) continue; // concluído, arquivado ou apagado: só marca como tratado

    const { data: devices } = await admin.from('push_tokens').select('token').eq('user_id', r.user_id);
    if (!devices?.length) continue;
    try {
      const results = await sendPush(devices.map((d) => d.token), { title, body, channelId: 'lembretes', data });
      const dead = results.filter((x) => x.unregistered).map((x) => x.token);
      if (dead.length) await admin.from('push_tokens').delete().eq('user_id', r.user_id).in('token', dead);
      if (results.some((x) => x.ok)) sent++;
    } catch (e) {
      console.error('reminders-dispatch', e instanceof Error ? e.message : e);
    }
  }
  return json({ processed: due.length, sent, doses: doses.notified });
});
