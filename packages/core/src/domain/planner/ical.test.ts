import { describe, expect, it } from 'vitest';

import { isGoogleIcalUrl, parseIcal, parseIcalTime } from './ical.ts';

const SP = 'America/Sao_Paulo';
const ICS = [
  'BEGIN:VCALENDAR',
  'PRODID:-//Google Inc//Google Calendar 70.9054//EN',
  'BEGIN:VEVENT',
  'DTSTART;TZID=America/Sao_Paulo:20261130T070000',
  'DTEND;TZID=America/Sao_Paulo:20261130T080000',
  'RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR',
  'EXDATE;TZID=America/Sao_Paulo:20261202T070000',
  'UID:academia@google.com',
  'SUMMARY:Academia\\, treino A',
  'LOCATION:Rua X\\, 100',
  'DESCRIPTION:Levar toalha\\nE garrafa',
  'BEGIN:VALARM',
  'ACTION:DISPLAY',
  'SUMMARY:alarme que deve ser ignorado',
  'END:VALARM',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'DTSTART;TZID=America/Sao_Paulo:20261204T180000',
  'DTEND;TZID=America/Sao_Paulo:20261204T190000',
  'RECURRENCE-ID;TZID=America/Sao_Paulo:20261204T070000',
  'UID:academia@google.com',
  'SUMMARY:Academia (remarcada)',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'DTSTART;VALUE=DATE:20261225',
  'DTEND;VALUE=DATE:20261226',
  'UID:natal@google.com',
  'SUMMARY:Natal',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'DTSTART:20261210T150000Z',
  'DURATION:PT1H30M',
  'UID:reuniao-com-titulo-muito-longo-que-foi-quebrado-em-duas-linhas@goo',
  ' gle.com',
  'SUMMARY:Reunião',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'DTSTART:20261211T150000Z',
  'DTEND:20261211T160000Z',
  'UID:cancelado@google.com',
  'STATUS:CANCELLED',
  'SUMMARY:Cancelado',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

describe('parseIcal', () => {
  const cal = parseIcal(ICS, SP);
  const byUid = (uid: string) => cal.events.find((e) => e.uid === uid)!;

  it('lê eventos e ignora os cancelados e os alarmes', () => {
    expect(cal.events.map((e) => e.uid)).toEqual([
      'academia@google.com',
      'natal@google.com',
      'reuniao-com-titulo-muito-longo-que-foi-quebrado-em-duas-linhas@google.com',
    ]);
  });

  it('evento recorrente com fuso, texto escapado, exceções', () => {
    const e = byUid('academia@google.com');
    expect(e.title).toBe('Academia, treino A');
    expect(e.location).toBe('Rua X, 100');
    expect(e.notes).toBe('Levar toalha\nE garrafa');
    expect(e.startsAt.toISOString()).toBe('2026-11-30T10:00:00.000Z');
    expect(e.rrule).toBe('FREQ=WEEKLY;BYDAY=MO,WE,FR');
    expect(e.exdates.map((d) => d.toISOString())).toEqual(['2026-12-02T10:00:00.000Z']);
  });

  it('ocorrência remarcada vira exceção', () => {
    expect(cal.overrides).toHaveLength(1);
    expect(cal.overrides[0]).toMatchObject({ uid: 'academia@google.com', canceled: false });
    expect(cal.overrides[0]!.originalStart.toISOString()).toBe('2026-12-04T10:00:00.000Z');
    expect(cal.overrides[0]!.startsAt.toISOString()).toBe('2026-12-04T21:00:00.000Z');
  });

  it('dia inteiro usa o fuso da usuária e fim exclusivo', () => {
    const e = byUid('natal@google.com');
    expect(e.allDay).toBe(true);
    expect(e.startsAt.toISOString()).toBe('2026-12-25T03:00:00.000Z');
    expect(e.endsAt.toISOString()).toBe('2026-12-26T03:00:00.000Z');
  });

  it('UTC com DURATION e linha continuada', () => {
    const e = byUid('reuniao-com-titulo-muito-longo-que-foi-quebrado-em-duas-linhas@google.com');
    expect(e.endsAt.getTime() - e.startsAt.getTime()).toBe(90 * 60_000);
  });
});

describe('parseIcalTime', () => {
  it('fuso desconhecido cai no fuso da usuária', () => {
    expect(parseIcalTime('20261201T090000', { TZID: 'E. South America Standard Time' }, SP).date.toISOString()).toBe('2026-12-01T12:00:00.000Z');
  });
  it('recusa formato inválido', () => {
    expect(() => parseIcalTime('2026-12-01', {}, SP)).toThrow(RangeError);
  });
});

describe('isGoogleIcalUrl', () => {
  it.each([
    ['https://calendar.google.com/calendar/ical/abc%40gmail.com/private-123/basic.ics', true],
    ['http://calendar.google.com/calendar/ical/x/basic.ics', false],
    ['https://calendar.google.com.evil.com/calendar/ical/x/basic.ics', false],
    ['https://example.com/calendar/ical/x/basic.ics', false],
    ['https://calendar.google.com/calendar/embed?src=x', false],
    ['não é url', false],
  ])('%s → %s', (url, ok) => {
    expect(isGoogleIcalUrl(url)).toBe(ok);
  });
});
