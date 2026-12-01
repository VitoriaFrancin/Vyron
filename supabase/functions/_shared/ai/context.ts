// Ferramenta de contexto: fuso, data/hora locais e permissões. Sem dados sensíveis.
import { z } from 'zod';

import { civilToIso, formatLongDate, today, toLocal } from '../core/index.ts';
import { defineTool, ok, permissions } from './tools.ts';

export const contextTool = defineTool({
  name: 'vyron_get_context',
  title: 'Contexto do Vyron',
  description: 'Nome, fuso horário, data e hora atuais da usuária e permissões por módulo. Chame antes de interpretar datas como "amanhã".',
  input: z.object({}),
  perm: null,
  run: async (ctx) => {
    const now = new Date();
    const l = toLocal(now, ctx.timezone);
    const [{ data: profile }, perms] = await Promise.all([ctx.db.from('profiles').select('display_name').single(), permissions(ctx)]);
    return ok({
      name: profile?.display_name ?? null,
      timezone: ctx.timezone,
      today: civilToIso(today(ctx.timezone, now)),
      today_label: formatLongDate(now, ctx.timezone),
      now_local: `${String(l.hour).padStart(2, '0')}:${String(l.minute).padStart(2, '0')}`,
      permissions: Object.fromEntries(perms),
      modules_available: ['planner', 'routines'],
    });
  },
});
