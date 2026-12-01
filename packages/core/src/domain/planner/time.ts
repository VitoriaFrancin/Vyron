// Utilitários de data/hora com fuso horário, sem dependências (usa Intl).
// "Data civil" = dia do calendário local (ano, mês 1–12, dia), sem hora nem fuso.

export type CivilDate = { year: number; month: number; day: number };
export type LocalDateTime = CivilDate & { hour: number; minute: number; second: number };

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatters.set(timeZone, f);
  }
  return f;
}

/** Componentes de data/hora de um instante no fuso informado. */
export function toLocal(date: Date, timeZone: string): LocalDateTime {
  const parts: Record<string, number> = {};
  for (const p of formatter(timeZone).formatToParts(date)) {
    if (p.type !== 'literal') parts[p.type] = Number(p.value);
  }
  return {
    year: parts.year!,
    month: parts.month!,
    day: parts.day!,
    hour: parts.hour! % 24,
    minute: parts.minute!,
    second: parts.second!,
  };
}

function offsetMs(date: Date, timeZone: string): number {
  const l = toLocal(date, timeZone);
  const asUtc = Date.UTC(l.year, l.month - 1, l.day, l.hour, l.minute, l.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** Instante (UTC) correspondente a uma data/hora local no fuso informado. */
export function fromLocal(l: LocalDateTime, timeZone: string): Date {
  const wall = Date.UTC(l.year, l.month - 1, l.day, l.hour, l.minute, l.second);
  let guess = wall - offsetMs(new Date(wall), timeZone);
  const corrected = wall - offsetMs(new Date(guess), timeZone);
  if (corrected !== guess) guess = corrected;
  return new Date(guess);
}

export function addDays(d: CivilDate, n: number): CivilDate {
  const t = new Date(Date.UTC(d.year, d.month - 1, d.day + n));
  return { year: t.getUTCFullYear(), month: t.getUTCMonth() + 1, day: t.getUTCDate() };
}

/** 0 = domingo … 6 = sábado. */
export function weekday(d: CivilDate): number {
  return new Date(Date.UTC(d.year, d.month - 1, d.day)).getUTCDay();
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function compareCivil(a: CivilDate, b: CivilDate): number {
  return a.year - b.year || a.month - b.month || a.day - b.day;
}

/** "2026-12-01" */
export function civilToIso(d: CivilDate): string {
  return `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`;
}

export function civilFromIso(iso: string): CivilDate {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) throw new RangeError(`Data inválida: ${iso}`);
  const d = { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
  if (d.month < 1 || d.month > 12 || d.day < 1 || d.day > daysInMonth(d.year, d.month)) {
    throw new RangeError(`Data inválida: ${iso}`);
  }
  return d;
}

/** Hoje (data civil) no fuso informado. */
export function today(timeZone: string, now: Date = new Date()): CivilDate {
  const l = toLocal(now, timeZone);
  return { year: l.year, month: l.month, day: l.day };
}

export type Range = { from: Date; to: Date };

/** Intervalo [início, fim) de um dia local. */
export function dayRange(d: CivilDate, timeZone: string): Range {
  const next = addDays(d, 1);
  return {
    from: fromLocal({ ...d, hour: 0, minute: 0, second: 0 }, timeZone),
    to: fromLocal({ ...next, hour: 0, minute: 0, second: 0 }, timeZone),
  };
}

/** Semana (segunda a domingo) que contém a data. */
export function weekRange(d: CivilDate, timeZone: string): Range & { start: CivilDate } {
  const monday = addDays(d, -((weekday(d) + 6) % 7));
  return { start: monday, from: dayRange(monday, timeZone).from, to: dayRange(addDays(monday, 7), timeZone).from };
}

/** Mês que contém a data. */
export function monthRange(d: CivilDate, timeZone: string): Range {
  const first = { year: d.year, month: d.month, day: 1 };
  const nextFirst = d.month === 12 ? { year: d.year + 1, month: 1, day: 1 } : { year: d.year, month: d.month + 1, day: 1 };
  return { from: dayRange(first, timeZone).from, to: dayRange(nextFirst, timeZone).from };
}
