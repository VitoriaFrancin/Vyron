import { describe, expect, it } from 'vitest';

import { splitChunks } from './chunks.ts';

describe('splitChunks', () => {
  it('reconstrói o texto original', () => {
    const value = 'x'.repeat(4500) + 'ção✓';
    const parts = splitChunks(value, 1800);
    expect(parts).toHaveLength(3);
    expect(parts.every((p) => p.length <= 1800)).toBe(true);
    expect(parts.join('')).toBe(value);
  });
  it('texto vazio vira um pedaço vazio', () => {
    expect(splitChunks('', 10)).toEqual(['']);
  });
  it('rejeita tamanho inválido', () => {
    expect(() => splitChunks('abc', 0)).toThrow(RangeError);
  });
});
