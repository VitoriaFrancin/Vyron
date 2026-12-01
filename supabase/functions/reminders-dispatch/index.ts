// Envia os lembretes vencidos (chamada pelo pg_cron a cada minuto).
// Autenticação: header x-cron-secret conferido contra o Vault (public.verify_cron_secret).
// Usa a service_role só aqui, no servidor; nunca no app nem nas ferramentas da IA.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';

import { createClient } from '@supabase/supabase-js';

import { weekdaysToRRule } from '../_shared/core/domain/habits/habits.ts';
import { nextOccurrenceStart, reminderAt } from '../_shared/core/domain/planner/reminders.ts';
import { civilToIso, fromLocal, toLocal, today } from '../_shared/core/domain/planner/time.ts';
import { sendPush } from '../_shared/fcm/fcm.ts';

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
  remind_at: string;
  offset_minutes: number;
};

/** Próximo lembrete de algo que se repete nos dias da semana, num horário local fixo. */
async function scheduleWeekly(r: Reminder, target: { habit_id?: string; routine_id?: string }, time: string, weekdays: number[] | null, tz: string, after: Date) {
  const [h, m] = time.split(':').map(Number);
  const start = fromLocal({ ...today(tz, after), hour: h ?? 0, minute: m ?? 0, second: 0 }, tz);
  const next = nextOccurrenceStart({ startsAt: start, endsAt: start, timezone: tz, rrule: weekdaysToRRule(weekdays) }, 0, after);
  if (next) await admin.from('reminders').insert({ user_id: r.user_id, ...target, offset_minutes: 0, remind_at: next.toISOString() });
}

Deno.serve(async (req) => {
  const token = req.headers.get('x-cron-secret') ?? '';
  const { data: ok } = await admin.rpc('verify_cron_secret', { token });
  if (ok !== true) return json({ error: 'unauthorized' }, 401);

  const now = new Date();
  const stale = new Date(now.getTime() - 6 * 3600_000).toISOString();
  // Lembretes atrasados demais (servidor fora do ar, por exemplo) não são enviados de surpresa depois.
  await admin.from('reminders').update({ sent_at: now.toISOString() }).is('sent_at', null).lt('remind_at', stale);

  const { data: due, error } = await admin
    .from('reminders')
    .select('id, user_id, task_id, event_id, habit_id, routine_id, remind_at, offset_minutes')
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
  return json({ processed: due.length, sent });
});
