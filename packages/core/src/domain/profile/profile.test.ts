import { describe, expect, it } from 'vitest';

import { displayNameSchema, formatLongDate, greetingFor, hourIn } from './profile.ts';

const SP = 'America/Sao_Paulo';

describe('displayNameSchema', () => {
  it('aceita e apara nomes válidos', () => {
    expect(displayNameSchema.parse('  Vitória ')).toBe('Vitória');
  });
  it.each(['', '   ', 'x'.repeat(81)])('rejeita %j', (value) => {
    expect(displayNameSchema.safeParse(value).success).toBe(false);
  });
});

describe('greetingFor', () => {
  // São Paulo = UTC-3 (sem horário de verão desde 2019)
  it.each([
    ['2026-12-01T07:59:00Z', 'Boa noite'], // 04:59
    ['2026-12-01T08:00:00Z', 'Bom dia'], // 05:00
    ['2026-12-01T14:59:00Z', 'Bom dia'], // 11:59
    ['2026-12-01T15:00:00Z', 'Boa tarde'], // 12:00
    ['2026-12-01T20:59:00Z', 'Boa tarde'], // 17:59
    ['2026-12-01T21:00:00Z', 'Boa noite'], // 18:00
    ['2026-12-02T02:30:00Z', 'Boa noite'], // 23:30
  ])('%s em São Paulo → %s', (iso, expected) => {
    expect(greetingFor(new Date(iso), SP)).toBe(expected);
  });

  it('usa o fuso informado, não o do aparelho', () => {
    const date = new Date('2026-12-01T12:00:00Z');
    expect(hourIn(date, 'Asia/Tokyo')).toBe(21);
    expect(hourIn(date, SP)).toBe(9);
  });

  it('cai para o horário do aparelho com fuso inválido', () => {
    const date = new Date('2026-12-01T12:00:00Z');
    expect(hourIn(date, 'Lua/Base')).toBe(date.getHours());
  });
});

describe('formatLongDate', () => {
  it('formata em português no fuso do usuário', () => {
    expect(formatLongDate(new Date('2026-12-02T01:00:00Z'), SP)).toBe('terça-feira, 1 de dezembro');
  });
});
