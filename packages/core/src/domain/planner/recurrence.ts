// Recorrência de eventos: subconjunto da RRULE (RFC 5545) que o Vyron suporta.
// FREQ=DAILY|WEEKLY|MONTHLY|YEARLY; INTERVAL; BYDAY (só WEEKLY, ex. MO,WE,FR); BYMONTHDAY (só MONTHLY);
// COUNT; UNTIL. Regras fora disso são recusadas — melhor avisar do que repetir no dia errado.
// As ocorrências mantêm a HORA LOCAL do evento no seu fuso, inclusive em mudanças de horário de verão.

import {
  addDays,
  type CivilDate,
  compareCivil,
  daysInMonth,
  fromLocal,
  type Range,
  toLocal,
  weekday,
} from './time.ts';

export type Freq = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
const DAY_CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'] as const;

export type RRule = {
  freq: Freq;
  interval: number;
  byDay?: number[]; // 0 = domingo
  byMonthDay?: number;
  count?: number;
  until?: Date;
};

export class UnsupportedRRuleError extends Error {}

function parseUntil(v: string): Date {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})Z?)?$/.exec(v);
  if (!m) throw new UnsupportedRRuleError(`UNTIL inválido: ${v}`);
  const [, y, mo, d, h = '23', mi = '59', s = '59'] = m;
  return new Date(Date.UTC(+y!, +mo! - 1, +d!, +h, +mi, +s));
}

export function parseRRule(rule: string): RRule {
  const fields = new Map<string, string>();
  for (const part of rule.trim().replace(/^RRULE:/, '').split(';')) {
    const [k, v] = part.split('=');
    if (!k || v === undefined || fields.has(k)) throw new UnsupportedRRuleError(`Parte inválida: ${part}`);
    fields.set(k, v);
  }
  const freq = fields.get('FREQ');
  if (freq !== 'DAILY' && freq !== 'WEEKLY' && freq !== 'MONTHLY' && freq !== 'YEARLY') {
    throw new UnsupportedRRuleError(`FREQ não suportada: ${freq ?? '(ausente)'}`);
  }
  const out: RRule = { freq, interval: 1 };
  for (const [k, v] of fields) {
    switch (k) {
      case 'FREQ':
      case 'WKST':
        break;
      case 'INTERVAL': {
        const n = Number(v);
        if (!Number.isInteger(n) || n < 1 || n > 1000) throw new UnsupportedRRuleError(`INTERVAL inválido: ${v}`);
        out.interval = n;
        break;
      }
      case 'COUNT': {
        const n = Number(v);
        if (!Number.isInteger(n) || n < 1 || n > 5000) throw new UnsupportedRRuleError(`COUNT inválido: ${v}`);
        out.count = n;
        break;
      }
      case 'UNTIL':
        out.until = parseUntil(v);
        break;
      case 'BYDAY': {
        if (freq !== 'WEEKLY') throw new UnsupportedRRuleError('BYDAY só é suportado com FREQ=WEEKLY');
        const days = v.split(',').map((c) => DAY_CODES.indexOf(c as (typeof DAY_CODES)[number]));
        if (days.some((d) => d < 0)) throw new UnsupportedRRuleError(`BYDAY não suportado: ${v}`);
        out.byDay = [...new Set(days)].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
        break;
      }
      case 'BYMONTHDAY': {
        const n = Number(v);
        if (freq !== 'MONTHLY' || !Number.isInteger(n) || n < 1 || n > 31) {
          throw new UnsupportedRRuleError(`BYMONTHDAY não suportado: ${v}`);
        }
        out.byMonthDay = n;
        break;
      }
      default:
        throw new UnsupportedRRuleError(`Parte não suportada: ${k}`);
    }
  }
  if (out.count !== undefined && out.until !== undefined) throw new UnsupportedRRuleError('COUNT e UNTIL juntos');
  return out;
}

export type EventLike = {
  startsAt: Date;
  endsAt: Date;
  timezone: string;
  rrule?: string | null;
};

export type EventException = {
  originalStart: Date;
  canceled: boolean;
  newStartsAt?: Date | null;
  newEndsAt?: Date | null;
};

export type Occurrence = { start: Date; end: Date; originalStart: Date; moved: boolean };

const MAX_ITERATIONS = 20000;

/** Datas civis candidatas, em ordem, a partir da data inicial do evento. */
function* candidateDates(start: CivilDate, rule: RRule): Generator<CivilDate> {
  switch (rule.freq) {
    case 'DAILY':
      for (let i = 0; ; i += rule.interval) yield addDays(start, i);
    case 'WEEKLY': {
      const days = rule.byDay ?? [weekday(start)];
      const monday = addDays(start, -((weekday(start) + 6) % 7));
      for (let w = 0; ; w += rule.interval) {
        for (const d of days) {
          const date = addDays(monday, w * 7 + ((d + 6) % 7));
          if (compareCivil(date, start) >= 0) yield date;
        }
      }
    }
    case 'MONTHLY': {
      const dom = rule.byMonthDay ?? start.day;
      for (let i = 0; ; i += rule.interval) {
        const m0 = start.month - 1 + i;
        const year = start.year + Math.floor(m0 / 12);
        const month = (m0 % 12) + 1;
        if (dom <= daysInMonth(year, month)) {
          const date = { year, month, day: dom };
          if (compareCivil(date, start) >= 0) yield date; // meses sem o dia (ex. 31) são pulados
        }
      }
    }
    case 'YEARLY':
      for (let i = 0; ; i += rule.interval) {
        const year = start.year + i;
        if (start.day <= daysInMonth(year, start.month)) yield { year, month: start.month, day: start.day };
      }
  }
}

/**
 * Ocorrências do evento que intersectam o intervalo [from, to).
 * Aplica exceções: ocorrências canceladas somem; movidas aparecem no novo horário.
 */
export function expandOccurrences(event: EventLike, range: Range, exceptions: EventException[] = []): Occurrence[] {
  const duration = event.endsAt.getTime() - event.startsAt.getTime();
  const byOriginal = new Map(exceptions.map((e) => [e.originalStart.getTime(), e]));
  const out: Occurrence[] = [];

  const push = (originalStart: Date) => {
    const ex = byOriginal.get(originalStart.getTime());
    if (ex?.canceled) return;
    const moved = Boolean(ex?.newStartsAt && ex.newEndsAt);
    const start = moved ? ex!.newStartsAt! : originalStart;
    const end = moved ? ex!.newEndsAt! : new Date(originalStart.getTime() + duration);
    const intersects = start < range.to && (end > range.from || (end.getTime() === start.getTime() && start >= range.from));
    if (intersects) out.push({ start, end, originalStart, moved });
  };

  if (!event.rrule) {
    push(event.startsAt);
    return out;
  }

  const rule = parseRRule(event.rrule);
  const local = toLocal(event.startsAt, event.timezone);
  const startDate = { year: local.year, month: local.month, day: local.day };
  // Ocorrências movidas podem cair no intervalo mesmo se a original estiver fora: olhar um pouco além.
  const horizon = Math.max(
    range.to.getTime(),
    ...exceptions.filter((e) => e.newStartsAt && e.newStartsAt < range.to).map((e) => e.originalStart.getTime() + 1),
  );

  let produced = 0;
  let iterations = 0;
  for (const date of candidateDates(startDate, rule)) {
    if (++iterations > MAX_ITERATIONS) break;
    const occStart = fromLocal({ ...date, hour: local.hour, minute: local.minute, second: local.second }, event.timezone);
    if (rule.until && occStart > rule.until) break;
    if (occStart.getTime() >= horizon) break;
    produced++;
    push(occStart);
    if (rule.count !== undefined && produced >= rule.count) break;
  }
  return out.sort((a, b) => a.start.getTime() - b.start.getTime());
}

/** Descrição curta em português, ex.: "Toda semana: seg, qua, sex". */
export function describeRRule(rule: string): string {
  const r = parseRRule(rule);
  const names = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const every = (one: string, many: string) => (r.interval === 1 ? one : `A cada ${r.interval} ${many}`);
  let text: string;
  switch (r.freq) {
    case 'DAILY':
      text = every('Todo dia', 'dias');
      break;
    case 'WEEKLY':
      text = every('Toda semana', 'semanas') + (r.byDay ? `: ${r.byDay.map((d) => names[d]).join(', ')}` : '');
      break;
    case 'MONTHLY':
      text = every('Todo mês', 'meses') + (r.byMonthDay ? `, dia ${r.byMonthDay}` : '');
      break;
    case 'YEARLY':
      text = every('Todo ano', 'anos');
      break;
  }
  if (r.count) text += ` · ${r.count} vezes`;
  return text;
}
