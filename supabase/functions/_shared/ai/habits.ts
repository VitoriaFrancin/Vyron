// Ferramentas de hábitos e rotinas (módulo 'routines'). Rodam com o token da usuária.
import { z } from 'zod';

import { civilFromIso, civilToIso, isDone, isScheduled, today, weekday } from '../core/index.ts';
import { defineTool, fail, ok, type ToolDef } from './tools.ts';

const READ = { module: 'routines', level: 'read' } as const;
const WRITE = { module: 'routines', level: 'write' } as const;
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe('AAAA-MM-DD; padrão: hoje');

const getDay = defineTool({
  name: 'habits_get_day',
  title: 'Hábitos e rotinas do dia',
  description: 'Hábitos programados no dia com o progresso de cada um, e as rotinas do dia com os passos feitos.',
  input: z.object({ date: isoDate.optional() }),
  perm: READ,
  run: async (ctx, { date }) => {
    const day = date ? civilFromIso(date) : today(ctx.timezone);
    const iso = civilToIso(day);
    const [{ data: habits }, { data: logs }, { data: routines }, { data: itemLogs }] = await Promise.all([
      ctx.db.from('habits').select('id, name, kind, target, unit, weekdays, created_at').is('archived_at', null),
      ctx.db.from('habit_logs').select('habit_id, value').eq('local_date', iso),
      ctx.db.from('routines').select('id, name, weekdays, start_time, routine_items(id, title, sort_order)').is('archived_at', null),
      ctx.db.from('routine_item_logs').select('item_id').eq('local_date', iso),
    ]);
    const value = (id: string) => Number(logs?.find((l) => l.habit_id === id)?.value ?? 0);
    const doneItems = new Set((itemLogs ?? []).map((l) => l.item_id));
    return ok({
      date: iso,
      habits: (habits ?? [])
        .filter((h) => isScheduled(h, day) && h.created_at.slice(0, 10) <= iso)
        .map((h) => ({
          id: h.id,
          name: h.name,
          kind: h.kind,
          target: Number(h.target),
          unit: h.unit,
          value: value(h.id),
          done: isDone({ target: Number(h.target) }, value(h.id)),
        })),
      routines: (routines ?? [])
        .filter((r) => r.weekdays.includes(weekday(day)))
        .map((r) => ({
          name: r.name,
          start_time: r.start_time?.slice(0, 5) ?? null,
          steps: [...(r.routine_items ?? [])].sort((a, b) => a.sort_order - b.sort_order).map((i) => ({ title: i.title, done: doneItems.has(i.id) })),
        })),
    });
  },
});

const logHabit = defineTool({
  name: 'habits_log',
  title: 'Registrar hábito',
  description:
    'Marca um hábito no dia. Sim/não: done=true/false. Quantidade: use add para somar (ex. +1 copo) ou set para definir o total do dia. ' +
    'Use o id de habits_get_day quando possível.',
  input: z.object({
    habit_id: z.uuid().optional(),
    habit_name: z.string().max(80).optional(),
    date: isoDate.optional(),
    done: z.boolean().optional(),
    add: z.number().min(-100000).max(100000).optional(),
    set: z.number().min(0).max(1000000).optional(),
  }),
  perm: WRITE,
  run: async (ctx, input) => {
    let q = ctx.db.from('habits').select('id, name, kind, target, unit').is('archived_at', null);
    q = input.habit_id ? q.eq('id', input.habit_id) : q.ilike('name', (input.habit_name ?? '').trim());
    const { data: found } = await q;
    if (!found?.length) return fail('Hábito não encontrado. Use habits_get_day para ver os nomes.');
    if (found.length > 1) return fail(`Mais de um hábito com esse nome: ${found.map((h) => h.name).join(', ')}. Use o id.`);
    const h = found[0]!;
    const iso = input.date ?? civilToIso(today(ctx.timezone));
    if (iso > civilToIso(today(ctx.timezone))) return fail('Não dá para registrar hábito em dia futuro.');

    const { data: log } = await ctx.db.from('habit_logs').select('value').eq('habit_id', h.id).eq('local_date', iso).maybeSingle();
    const current = Number(log?.value ?? 0);
    let next: number;
    if (h.kind === 'boolean') {
      if (input.done === undefined) return fail('Para hábito sim/não, informe done=true ou done=false.');
      next = input.done ? 1 : 0;
    } else if (input.set !== undefined) next = input.set;
    else if (input.add !== undefined) next = Math.max(0, current + input.add);
    else return fail('Para hábito de quantidade, informe add ou set.');

    // Zerar mantém o registro se o dia tiver nota (a nota é da usuária; a IA não apaga).
    if (next === 0) {
      const kept = await ctx.db.from('habit_logs').update({ value: 0 }).eq('habit_id', h.id).eq('local_date', iso).not('note', 'is', null);
      if (kept.error) throw kept.error;
    }
    const { error } =
      next === 0
        ? await ctx.db.from('habit_logs').delete().eq('habit_id', h.id).eq('local_date', iso).is('note', null)
        : await ctx.db.from('habit_logs').upsert({ habit_id: h.id, local_date: iso, value: next }, { onConflict: 'habit_id,local_date' });
    if (error) throw error;
    await ctx.db.from('audit_logs').insert({ action: 'habit_logged', entity: 'habits', entity_id: h.id, metadata: { date: iso } });
    return ok({ habit: h.name, date: iso, value: next, target: Number(h.target), unit: h.unit, done: next >= Number(h.target) });
  },
});

export const habitTools: ToolDef[] = [getDay, logHabit];
