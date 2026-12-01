import { describe, expect, it } from 'vitest';

import { describeRRule, expandOccurrences, parseRRule, UnsupportedRRuleError } from './recurrence.ts';
import { toLocal } from './time.ts';

const SP = 'America/Sao_Paulo';
const iso = (d: Date) => d.toISOString();
const range = (from: string, to: string) => ({ from: new Date(from), to: new Date(to) });
const ev = (startsAt: string, endsAt: string, rrule: string | null, timezone = SP) => ({
  startsAt: new Date(startsAt),
  endsAt: new Date(endsAt),
  rrule,
  timezone,
});

describe('parseRRule', () => {
  it('lê as partes suportadas', () => {
    expect(parseRRule('FREQ=WEEKLY;INTERVAL=2;BYDAY=FR,MO;COUNT=10')).toEqual({
      freq: 'WEEKLY',
      interval: 2,
      byDay: [1, 5],
      count: 10,
    });
  });
  it.each(['FREQ=HOURLY', 'FREQ=DAILY;BYDAY=MO', 'FREQ=MONTHLY;BYDAY=1MO', 'FREQ=DAILY;BYSETPOS=1', 'INTERVAL=2', 'FREQ=DAILY;COUNT=2;UNTIL=20270101'])(
    'recusa regra fora do suportado: %s',
    (r) => {
      expect(() => parseRRule(r)).toThrow(UnsupportedRRuleError);
    },
  );
});

describe('expandOccurrences', () => {
  it('evento sem repetição aparece só se cair no intervalo', () => {
    const e = ev('2026-12-01T10:00:00Z', '2026-12-01T11:00:00Z', null);
    expect(expandOccurrences(e, range('2026-12-01T00:00:00Z', '2026-12-02T00:00:00Z'))).toHaveLength(1);
    expect(expandOccurrences(e, range('2026-12-02T00:00:00Z', '2026-12-03T00:00:00Z'))).toHaveLength(0);
  });

  it('seg/qua/sex às 7h em São Paulo', () => {
    const e = ev('2026-11-30T10:00:00Z', '2026-11-30T11:00:00Z', 'FREQ=WEEKLY;BYDAY=MO,WE,FR'); // seg 30/11 07:00
    const occ = expandOccurrences(e, range('2026-11-30T03:00:00Z', '2026-12-07T03:00:00Z'));
    expect(occ.map((o) => iso(o.start))).toEqual(['2026-11-30T10:00:00.000Z', '2026-12-02T10:00:00.000Z', '2026-12-04T10:00:00.000Z']);
    expect(occ.every((o) => o.end.getTime() - o.start.getTime() === 3600_000)).toBe(true);
  });

  it('a cada 2 semanas', () => {
    const e = ev('2026-12-01T12:00:00Z', '2026-12-01T13:00:00Z', 'FREQ=WEEKLY;INTERVAL=2');
    const occ = expandOccurrences(e, range('2026-12-01T00:00:00Z', '2027-01-01T00:00:00Z'));
    expect(occ.map((o) => iso(o.start).slice(0, 10))).toEqual(['2026-12-01', '2026-12-15', '2026-12-29']);
  });

  it('COUNT conta desde o início, mesmo fora do intervalo', () => {
    const e = ev('2026-12-01T12:00:00Z', '2026-12-01T13:00:00Z', 'FREQ=DAILY;COUNT=5');
    const occ = expandOccurrences(e, range('2026-12-04T00:00:00Z', '2026-12-31T00:00:00Z'));
    expect(occ.map((o) => iso(o.start).slice(0, 10))).toEqual(['2026-12-04', '2026-12-05']);
  });

  it('UNTIL inclui o último dia', () => {
    const e = ev('2026-12-01T12:00:00Z', '2026-12-01T13:00:00Z', 'FREQ=DAILY;UNTIL=20261203');
    expect(expandOccurrences(e, range('2026-12-01T00:00:00Z', '2027-01-01T00:00:00Z'))).toHaveLength(3);
  });

  it('mensal no dia 31 pula meses curtos', () => {
    const e = ev('2027-01-31T12:00:00Z', '2027-01-31T13:00:00Z', 'FREQ=MONTHLY');
    const occ = expandOccurrences(e, range('2027-01-01T00:00:00Z', '2027-06-01T00:00:00Z'));
    expect(occ.map((o) => iso(o.start).slice(0, 10))).toEqual(['2027-01-31', '2027-03-31', '2027-05-31']);
  });

  it('anual em 29/02 só em anos bissextos', () => {
    const e = ev('2028-02-29T12:00:00Z', '2028-02-29T13:00:00Z', 'FREQ=YEARLY');
    const occ = expandOccurrences(e, range('2028-01-01T00:00:00Z', '2037-01-01T00:00:00Z'));
    expect(occ.map((o) => iso(o.start).slice(0, 4))).toEqual(['2028', '2032', '2036']);
  });

  it('mantém a hora local na mudança de horário de verão', () => {
    // Todo dia 9h em Nova York, atravessando 8/3/2026 (início do horário de verão)
    const e = ev('2026-03-06T14:00:00Z', '2026-03-06T15:00:00Z', 'FREQ=DAILY', 'America/New_York');
    const occ = expandOccurrences(e, range('2026-03-06T00:00:00Z', '2026-03-11T00:00:00Z'));
    expect(occ.map((o) => toLocal(o.start, 'America/New_York').hour)).toEqual([9, 9, 9, 9, 9]);
    expect(iso(occ[0]!.start)).toBe('2026-03-06T14:00:00.000Z');
    expect(iso(occ[4]!.start)).toBe('2026-03-10T13:00:00.000Z');
  });

  it('aplica exceções: cancelada some, movida muda de horário', () => {
    const e = ev('2026-11-30T10:00:00Z', '2026-11-30T11:00:00Z', 'FREQ=WEEKLY;BYDAY=MO,WE,FR');
    const occ = expandOccurrences(e, range('2026-11-30T03:00:00Z', '2026-12-07T03:00:00Z'), [
      { originalStart: new Date('2026-12-02T10:00:00Z'), canceled: true },
      {
        originalStart: new Date('2026-12-04T10:00:00Z'),
        canceled: false,
        newStartsAt: new Date('2026-12-04T21:00:00Z'),
        newEndsAt: new Date('2026-12-04T22:00:00Z'),
      },
    ]);
    expect(occ.map((o) => [iso(o.start), o.moved])).toEqual([
      ['2026-11-30T10:00:00.000Z', false],
      ['2026-12-04T21:00:00.000Z', true],
    ]);
  });

  it('ocorrência movida para dentro do intervalo aparece mesmo se a original estiver fora', () => {
    const e = ev('2026-12-01T12:00:00Z', '2026-12-01T13:00:00Z', 'FREQ=WEEKLY');
    const occ = expandOccurrences(e, range('2026-12-05T00:00:00Z', '2026-12-06T00:00:00Z'), [
      {
        originalStart: new Date('2026-12-08T12:00:00Z'),
        canceled: false,
        newStartsAt: new Date('2026-12-05T12:00:00Z'),
        newEndsAt: new Date('2026-12-05T13:00:00Z'),
      },
    ]);
    expect(occ).toHaveLength(1);
  });
});

describe('describeRRule', () => {
  it('descreve em português', () => {
    expect(describeRRule('FREQ=WEEKLY;BYDAY=MO,WE,FR')).toBe('Toda semana: seg, qua, sex');
    expect(describeRRule('FREQ=DAILY;INTERVAL=3;COUNT=10')).toBe('A cada 3 dias · 10 vezes');
    expect(describeRRule('FREQ=MONTHLY;BYMONTHDAY=10')).toBe('Todo mês, dia 10');
  });
});
