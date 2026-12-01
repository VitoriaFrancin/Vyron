// Ferramentas do Planner para o Claude. Rodam com o token da usuária (RLS vale) e exigem a
// permissão do módulo 'planner' ligada no app.
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

import {
  addDays,
  buildRRule,
  civilFromIso,
  civilToIso,
  dayRange,
  eventInputSchema,
  expandOccurrences,
  fromLocal,
  REPEAT_PRESETS,
  type RepeatPreset,
  taskInputSchema,
  today,
  toLocal,
} from '../../_shared/core/index.ts';
import { type Ctx, fail, ok, tool } from '../lib.ts';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe('Data no formato AAAA-MM-DD');
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).describe('Hora HH:MM (24 h)');
const TASK_COLS = 'id, title, status, priority, due_date, due_time, project_id, parent_task_id, notes';
const fmt = (d: Date, tz: string) => {
  const l = toLocal(d, tz);
  return `${civilToIso(l)} ${String(l.hour).padStart(2, '0')}:${String(l.minute).padStart(2, '0')}`;
};

async function projectIdByName(ctx: Ctx, name: string | undefined): Promise<string | null | 'not_found'> {
  if (!name) return null;
  const { data } = await ctx.db.from('projects').select('id, name').is('archived_at', null).ilike('name', name.trim());
  return data?.[0]?.id ?? 'not_found';
}

export function registerPlannerTools(server: McpServer, ctx: Ctx) {
  server.registerTool(
    'planner_get_schedule',
    {
      title: 'Agenda e tarefas de um período',
      description:
        'Compromissos (com repetições já calculadas) e tarefas com prazo no período, mais tarefas atrasadas. ' +
        'Use para "como está meu dia/semana", "o que tenho amanhã", planejar a rotina. Datas e horas no fuso da usuária.',
      inputSchema: {
        start_date: isoDate.optional().describe('Primeiro dia (AAAA-MM-DD). Padrão: hoje'),
        days: z.number().int().min(1).max(14).default(1).describe('Quantidade de dias (1 a 14)'),
      },
    },
    tool(ctx, 'planner_get_schedule', { module: 'planner', level: 'read' }, async ({ start_date, days }: { start_date?: string; days: number }) => {
      const first = start_date ? civilFromIso(start_date) : today(ctx.timezone);
      const last = addDays(first, days - 1);
      const range = { from: dayRange(first, ctx.timezone).from, to: dayRange(last, ctx.timezone).to };

      const { data: events, error: e1 } = await ctx.db
        .from('calendar_events')
        .select('id, title, location, starts_at, ends_at, all_day, timezone, rrule')
        .is('deleted_at', null)
        .lt('starts_at', range.to.toISOString())
        .or(`rrule.not.is.null,ends_at.gte.${range.from.toISOString()}`);
      if (e1) throw e1;
      const ids = (events ?? []).filter((e) => e.rrule).map((e) => e.id);
      const { data: exceptions } = ids.length
        ? await ctx.db.from('event_exceptions').select('event_id, original_start, canceled, new_starts_at, new_ends_at').in('event_id', ids)
        : { data: [] };
      const agenda = [];
      for (const ev of events ?? []) {
        let occ;
        try {
          occ = expandOccurrences(
            { startsAt: new Date(ev.starts_at), endsAt: new Date(ev.ends_at), timezone: ev.timezone, rrule: ev.rrule },
            range,
            (exceptions ?? [])
              .filter((x) => x.event_id === ev.id)
              .map((x) => ({
                originalStart: new Date(x.original_start),
                canceled: x.canceled,
                newStartsAt: x.new_starts_at ? new Date(x.new_starts_at) : null,
                newEndsAt: x.new_ends_at ? new Date(x.new_ends_at) : null,
              })),
          );
        } catch {
          occ = expandOccurrences({ startsAt: new Date(ev.starts_at), endsAt: new Date(ev.ends_at), timezone: ev.timezone }, range);
        }
        for (const o of occ) {
          agenda.push({
            event_id: ev.id,
            title: ev.title,
            location: ev.location,
            all_day: ev.all_day,
            start: ev.all_day ? civilToIso(toLocal(o.start, ctx.timezone)) : fmt(o.start, ctx.timezone),
            end: ev.all_day ? null : fmt(o.end, ctx.timezone),
            recurring: Boolean(ev.rrule),
          });
        }
      }
      agenda.sort((a, b) => a.start.localeCompare(b.start));

      const { data: tasks, error: e2 } = await ctx.db
        .from('tasks')
        .select(TASK_COLS)
        .is('deleted_at', null)
        .in('status', ['todo', 'doing'])
        .lte('due_date', civilToIso(last))
        .order('due_date');
      if (e2) throw e2;
      const firstIso = civilToIso(first);
      return ok({
        timezone: ctx.timezone,
        period: { start: firstIso, end: civilToIso(last) },
        agenda,
        tasks_due: (tasks ?? []).filter((t) => t.due_date! >= firstIso),
        overdue_tasks: (tasks ?? []).filter((t) => t.due_date! < firstIso),
      });
    }),
  );

  server.registerTool(
    'planner_list_tasks',
    {
      title: 'Listar tarefas',
      description: 'Lista tarefas abertas (padrão) ou concluídas recentemente, opcionalmente de um projeto.',
      inputSchema: {
        status: z.enum(['open', 'done']).default('open'),
        project_name: z.string().max(80).optional(),
      },
    },
    tool(ctx, 'planner_list_tasks', { module: 'planner', level: 'read' }, async ({ status, project_name }: { status: 'open' | 'done'; project_name?: string }) => {
      const projectId = await projectIdByName(ctx, project_name);
      if (projectId === 'not_found') return fail(`Projeto "${project_name}" não encontrado.`);
      let q = ctx.db.from('tasks').select(TASK_COLS).is('deleted_at', null).limit(100);
      q = status === 'open' ? q.in('status', ['todo', 'doing']) : q.eq('status', 'done').order('completed_at', { ascending: false });
      if (projectId) q = q.eq('project_id', projectId);
      const { data, error } = await q;
      if (error) throw error;
      return ok({ tasks: data });
    }),
  );

  server.registerTool(
    'planner_create_task',
    {
      title: 'Criar tarefa',
      description:
        'Cria uma tarefa no Planner. Confirme com a usuária quando título ou data forem ambíguos. ' +
        'Datas relativas ("amanhã", "sexta") devem ser convertidas para AAAA-MM-DD no fuso dela (veja vyron_get_context).',
      inputSchema: {
        title: z.string().min(1).max(200),
        notes: z.string().max(5000).optional(),
        due_date: isoDate.optional(),
        due_time: hhmm.optional(),
        priority: z.number().int().min(0).max(3).default(0).describe('0 nenhuma, 1 baixa, 2 média, 3 alta'),
        project_name: z.string().max(80).optional().describe('Nome de um projeto existente'),
      },
    },
    tool(ctx, 'planner_create_task', { module: 'planner', level: 'write' }, async (input: {
      title: string;
      notes?: string;
      due_date?: string;
      due_time?: string;
      priority: number;
      project_name?: string;
    }) => {
      const projectId = await projectIdByName(ctx, input.project_name);
      if (projectId === 'not_found') return fail(`Projeto "${input.project_name}" não encontrado. Crie no app ou use outro nome.`);
      const parsed = taskInputSchema.safeParse({ ...input, project_id: projectId });
      if (!parsed.success) return fail(`Dados inválidos: ${parsed.error.issues.map((i) => i.message).join('; ')}`);
      const { data, error } = await ctx.db.from('tasks').insert(parsed.data).select(TASK_COLS).single();
      if (error) throw error;
      await ctx.db.from('audit_logs').insert({ action: 'task_created', entity: 'tasks', entity_id: data.id });
      return ok({ created: data, note: 'A usuária pode desfazer apagando a tarefa no app.' });
    }),
  );

  server.registerTool(
    'planner_update_task',
    {
      title: 'Atualizar tarefa',
      description: 'Conclui, reabre ou altera uma tarefa existente (título, prazo, prioridade). Use o id vindo de planner_list_tasks ou planner_get_schedule.',
      inputSchema: {
        task_id: z.uuid(),
        status: z.enum(['todo', 'doing', 'done', 'canceled']).optional(),
        title: z.string().min(1).max(200).optional(),
        due_date: isoDate.nullable().optional().describe('null remove a data'),
        due_time: hhmm.nullable().optional(),
        priority: z.number().int().min(0).max(3).optional(),
      },
    },
    tool(ctx, 'planner_update_task', { module: 'planner', level: 'write' }, async (input: {
      task_id: string;
      status?: string;
      title?: string;
      due_date?: string | null;
      due_time?: string | null;
      priority?: number;
    }) => {
      const { data: current, error: e1 } = await ctx.db.from('tasks').select(TASK_COLS).eq('id', input.task_id).is('deleted_at', null).maybeSingle();
      if (e1) throw e1;
      if (!current) return fail('Tarefa não encontrada.');
      const merged = {
        title: input.title ?? current.title,
        notes: current.notes,
        priority: input.priority ?? current.priority,
        due_date: input.due_date === undefined ? current.due_date : input.due_date,
        due_time: input.due_time === undefined ? current.due_time?.slice(0, 5) ?? null : input.due_time,
        project_id: current.project_id,
        parent_task_id: current.parent_task_id,
      };
      if (!merged.due_date) merged.due_time = null;
      const parsed = taskInputSchema.safeParse(merged);
      if (!parsed.success) return fail(`Dados inválidos: ${parsed.error.issues.map((i) => i.message).join('; ')}`);
      const { data, error } = await ctx.db
        .from('tasks')
        .update({ ...parsed.data, ...(input.status ? { status: input.status } : {}) })
        .eq('id', input.task_id)
        .select(TASK_COLS)
        .single();
      if (error) throw error;
      await ctx.db.from('audit_logs').insert({ action: 'task_updated', entity: 'tasks', entity_id: data.id });
      return ok({ updated: data });
    }),
  );

  server.registerTool(
    'planner_create_event',
    {
      title: 'Criar compromisso',
      description: 'Cria um compromisso na agenda do Vyron (não no Google Calendar). Horários no fuso da usuária.',
      inputSchema: {
        title: z.string().min(1).max(200),
        date: isoDate,
        start_time: hhmm.optional().describe('Omitir para dia inteiro'),
        end_time: hhmm.optional(),
        location: z.string().max(300).optional(),
        notes: z.string().max(5000).optional(),
        repeat: z.enum(Object.keys(REPEAT_PRESETS) as [RepeatPreset, ...RepeatPreset[]]).default('none'),
        repeat_until: isoDate.optional(),
      },
    },
    tool(ctx, 'planner_create_event', { module: 'planner', level: 'write' }, async (input: {
      title: string;
      date: string;
      start_time?: string;
      end_time?: string;
      location?: string;
      notes?: string;
      repeat: RepeatPreset;
      repeat_until?: string;
    }) => {
      const day = civilFromIso(input.date);
      const allDay = !input.start_time;
      const at = (t: string) => {
        const [h, m] = t.split(':').map(Number);
        return fromLocal({ ...day, hour: h!, minute: m!, second: 0 }, ctx.timezone);
      };
      const startsAt = allDay ? fromLocal({ ...day, hour: 0, minute: 0, second: 0 }, ctx.timezone) : at(input.start_time!);
      const endsAt = allDay
        ? fromLocal({ ...addDays(day, 1), hour: 0, minute: 0, second: 0 }, ctx.timezone)
        : input.end_time
          ? at(input.end_time)
          : new Date(startsAt.getTime() + 3600_000);
      const parsed = eventInputSchema.safeParse({
        title: input.title,
        notes: input.notes ?? null,
        location: input.location ?? null,
        starts_at: startsAt.toISOString(),
        ends_at: endsAt.toISOString(),
        all_day: allDay,
        timezone: ctx.timezone,
        rrule: buildRRule(input.repeat, input.repeat_until),
      });
      if (!parsed.success) return fail(`Dados inválidos: ${parsed.error.issues.map((i) => i.message).join('; ')}`);
      const { data, error } = await ctx.db.from('calendar_events').insert(parsed.data).select('id, title, starts_at, ends_at, rrule').single();
      if (error) throw error;
      await ctx.db.from('audit_logs').insert({ action: 'event_created', entity: 'calendar_events', entity_id: data.id });
      return ok({ created: { ...data, start: fmt(startsAt, ctx.timezone), end: fmt(endsAt, ctx.timezone) } });
    }),
  );
}
