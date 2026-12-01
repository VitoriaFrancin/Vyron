// Leitura de agendas iCalendar (RFC 5545) — o formato do "endereço secreto" do Google Calendar.
// Converte VEVENTs em eventos do Vyron: horários em UTC, dia inteiro, repetição, exceções.

import { addDays, civilFromIso, fromLocal, type LocalDateTime } from './time.ts';

type Prop = { name: string; params: Record<string, string>; value: string };

/** Desdobra linhas continuadas (que começam com espaço ou tab) e separa propriedades. */
function parseLines(text: string): Prop[] {
  const raw = text.replace(/\r\n|\r/g, '\n').split('\n');
  const lines: string[] = [];
  for (const l of raw) {
    if ((l.startsWith(' ') || l.startsWith('\t')) && lines.length) lines[lines.length - 1] += l.slice(1);
    else if (l.trim() !== '') lines.push(l);
  }
  return lines.map((line) => {
    // O nome e os parâmetros vão até o primeiro ':' que não esteja entre aspas.
    let i = 0;
    let quoted = false;
    for (; i < line.length; i++) {
      if (line[i] === '"') quoted = !quoted;
      else if (line[i] === ':' && !quoted) break;
    }
    const head = line.slice(0, i);
    const value = line.slice(i + 1);
    const [name, ...rest] = head.split(';');
    const params: Record<string, string> = {};
    for (const p of rest) {
      const eq = p.indexOf('=');
      if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, '');
    }
    return { name: (name ?? '').toUpperCase(), params, value };
  });
}

function unescapeText(v: string): string {
  return v.replace(/\\([\;,nN])/g, (_, c: string) => (c === 'n' || c === 'N' ? '\n' : c));
}

export type IcalTime = { date: Date; allDay: boolean };

/** Interpreta DTSTART/DTEND/RECURRENCE-ID/EXDATE: UTC (Z), com TZID, flutuante ou só data. */
export function parseIcalTime(value: string, params: Record<string, string>, defaultTz: string): IcalTime {
  const v = value.trim();
  if (params.VALUE === 'DATE' || /^\d{8}$/.test(v)) {
    const iso = `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}`;
    return { date: fromLocal({ ...civilFromIso(iso), hour: 0, minute: 0, second: 0 }, defaultTz), allDay: true };
  }
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/.exec(v);
  if (!m) throw new RangeError(`Data/hora iCal inválida: ${v}`);
  const parts: LocalDateTime = { year: +m[1]!, month: +m[2]!, day: +m[3]!, hour: +m[4]!, minute: +m[5]!, second: +m[6]! };
  if (m[7] === 'Z') return { date: new Date(Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second)), allDay: false };
  let tz = params.TZID ?? defaultTz;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
  } catch {
    tz = defaultTz; // fuso desconhecido (ex. nome do Windows): usa o da usuária
  }
  return { date: fromLocal(parts, tz), allDay: false };
}

/** Duração ISO 8601 simples do iCal (P1D, PT1H30M, P1W) em milissegundos. */
function parseDuration(v: string): number {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(v.trim());
  if (!m) return 0;
  const [, sign, w, d, h, mi, s] = m;
  const ms = (+(w ?? 0) * 7 * 86400 + +(d ?? 0) * 86400 + +(h ?? 0) * 3600 + +(mi ?? 0) * 60 + +(s ?? 0)) * 1000;
  return sign === '-' ? -ms : ms;
}

export type IcalEvent = {
  uid: string;
  title: string;
  notes: string | null;
  location: string | null;
  startsAt: Date;
  endsAt: Date;
  allDay: boolean;
  timezone: string;
  rrule: string | null;
  exdates: Date[];
};
export type IcalOverride = { uid: string; originalStart: Date; canceled: boolean; startsAt: Date; endsAt: Date };
export type IcalCalendar = { events: IcalEvent[]; overrides: IcalOverride[] };

const RRULE_DB_PATTERN = /^FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)(;[A-Z]+=[A-Z0-9,+-]+)*$/;

export function parseIcal(text: string, defaultTz: string): IcalCalendar {
  const events: IcalEvent[] = [];
  const overrides: IcalOverride[] = [];
  let cur: Prop[] | null = null;
  let depth = 0;

  for (const p of parseLines(text)) {
    if (p.name === 'BEGIN' && p.value.toUpperCase() === 'VEVENT') {
      cur = [];
      depth = 0;
      continue;
    }
    if (!cur) continue;
    if (p.name === 'BEGIN') depth++; // VALARM etc.: ignorados
    else if (p.name === 'END' && p.value.toUpperCase() !== 'VEVENT') depth--;
    else if (p.name === 'END') {
      const ev = toEvent(cur, defaultTz);
      if (ev?.kind === 'event') events.push(ev.value);
      else if (ev?.kind === 'override') overrides.push(ev.value);
      cur = null;
    } else if (depth === 0) cur.push(p);
  }
  return { events, overrides };
}

function toEvent(props: Prop[], tz: string): { kind: 'event'; value: IcalEvent } | { kind: 'override'; value: IcalOverride } | null {
  const get = (n: string) => props.find((p) => p.name === n);
  const uid = get('UID')?.value.trim();
  const dtstart = get('DTSTART');
  if (!uid || !dtstart) return null;
  const start = parseIcalTime(dtstart.value, dtstart.params, tz);
  const dtend = get('DTEND');
  const duration = get('DURATION');
  const endsAt = dtend
    ? parseIcalTime(dtend.value, dtend.params, tz).date
    : duration
      ? new Date(start.date.getTime() + parseDuration(duration.value))
      : start.allDay
        ? fromLocal({ ...addDays(civilOf(start.date, tz), 1), hour: 0, minute: 0, second: 0 }, tz)
        : start.date;
  const canceled = get('STATUS')?.value.trim().toUpperCase() === 'CANCELLED';

  const recurrenceId = get('RECURRENCE-ID');
  if (recurrenceId) {
    return {
      kind: 'override',
      value: { uid, originalStart: parseIcalTime(recurrenceId.value, recurrenceId.params, tz).date, canceled, startsAt: start.date, endsAt },
    };
  }
  if (canceled) return null;

  const rruleRaw = get('RRULE')?.value.trim().toUpperCase() ?? null;
  const exdates = props
    .filter((p) => p.name === 'EXDATE')
    .flatMap((p) => p.value.split(',').map((v) => parseIcalTime(v, p.params, tz).date));
  const title = unescapeText(get('SUMMARY')?.value ?? '').trim().slice(0, 200) || '(sem título)';
  const notes = get('DESCRIPTION') ? unescapeText(get('DESCRIPTION')!.value).slice(0, 5000) || null : null;
  const location = get('LOCATION') ? unescapeText(get('LOCATION')!.value).slice(0, 300) || null : null;

  return {
    kind: 'event',
    value: {
      uid: uid.slice(0, 512),
      title,
      notes,
      location,
      startsAt: start.date,
      endsAt: endsAt < start.date ? start.date : endsAt,
      allDay: start.allDay,
      timezone: dtstart.params.TZID && isValidTz(dtstart.params.TZID) ? dtstart.params.TZID : tz,
      rrule: rruleRaw && RRULE_DB_PATTERN.test(rruleRaw) && rruleRaw.length <= 300 ? rruleRaw : null,
      exdates,
    },
  };
}

function isValidTz(tz: string) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function civilOf(d: Date, tz: string) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' });
  return civilFromIso(f.format(d));
}

/** Só endereços secretos do Google Calendar são aceitos (evita o servidor buscar URLs arbitrárias). */
export function isGoogleIcalUrl(url: string): boolean {
  return /^https:\/\/calendar\.google\.com\/calendar\/ical\/[^\s?#]+\.ics$/.test(url.trim()) && url.length <= 2048;
}
