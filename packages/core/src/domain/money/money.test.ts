import { describe, expect, it } from 'vitest';

import { formatBRL, MAX_CENTS, parseBRL, splitInstallments } from './money.ts';

describe('parseBRL', () => {
  it.each([
    ['120', 12000],
    ['120,5', 12050],
    ['120,50', 12050],
    ['0,01', 1],
    ['1.234,56', 123456],
    ['R$ 1.234,56', 123456],
    ['R$1.000.000', 100000000],
    ['  45,90 ', 4590],
  ])('converte %s em %i centavos', (input, expected) => {
    expect(parseBRL(input)).toBe(expected);
  });

  it.each(['', 'abc', '-10', '120.50', '12,345', '1.23,00', '1,2,3', '10.0000'])('rejeita %j', (input) => {
    expect(parseBRL(input)).toBeNull();
  });

  it('rejeita valores acima do máximo', () => {
    expect(parseBRL('100.000.001')).toBeNull();
    expect(parseBRL('100.000.000')).toBe(MAX_CENTS);
  });
});

describe('formatBRL', () => {
  it('formata em pt-BR', () => {
    expect(formatBRL(123456).replace(/\s/u, ' ')).toBe('R$ 1.234,56');
    expect(formatBRL(0).replace(/\s/u, ' ')).toBe('R$ 0,00');
  });

  it('rejeita valores não inteiros', () => {
    expect(() => formatBRL(1.5)).toThrow(RangeError);
  });
});

describe('splitInstallments', () => {
  it('coloca a sobra de centavos na primeira parcela', () => {
    expect(splitInstallments(10000, 3)).toEqual([3334, 3333, 3333]);
  });

  it('mantém a soma igual ao total', () => {
    for (const [total, n] of [[1, 12], [99999, 7], [12345678, 24], [0, 3]] as const) {
      const parts = splitInstallments(total, n);
      expect(parts).toHaveLength(n);
      expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
      expect(Math.max(...parts) - Math.min(...parts)).toBeLessThanOrEqual(n - 1);
    }
  });

  it('valida entradas', () => {
    expect(() => splitInstallments(100, 0)).toThrow(RangeError);
    expect(() => splitInstallments(100, 73)).toThrow(RangeError);
    expect(() => splitInstallments(100, 1.5)).toThrow(RangeError);
    expect(() => splitInstallments(-1, 2)).toThrow();
  });
});
