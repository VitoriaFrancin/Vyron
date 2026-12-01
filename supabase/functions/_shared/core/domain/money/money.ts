import { z } from 'zod';

/** Maior valor aceito: R$ 100 milhões, em centavos. Evita erros de digitação absurdos. */
export const MAX_CENTS = 10_000_000_000;

/** Valor monetário em centavos (inteiro, não negativo). O sinal vem do tipo da transação. */
export const moneyCentsSchema = z.number().int().nonnegative().max(MAX_CENTS);
export type MoneyCents = z.infer<typeof moneyCentsSchema>;

const BRL_INPUT = /^(?:R\$\s*)?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/;

/**
 * Converte texto digitado em reais para centavos.
 * Aceita "120", "120,5", "120,50", "1.234,56", "R$ 1.234,56". Rejeita ponto decimal ("120.50"),
 * negativos e mais de 2 casas — ambíguo em pt-BR, melhor pedir correção do que adivinhar.
 */
export function parseBRL(input: string): MoneyCents | null {
  const match = BRL_INPUT.exec(input.trim());
  if (!match) return null;
  const reais = Number((match[1] ?? '').replaceAll('.', ''));
  const centavos = Number((match[2] ?? '0').padEnd(2, '0'));
  const result = moneyCentsSchema.safeParse(reais * 100 + centavos);
  return result.success ? result.data : null;
}

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** Formata centavos como moeda brasileira (ex.: 12050 → "R$ 120,50"). */
export function formatBRL(cents: number): string {
  if (!Number.isSafeInteger(cents)) throw new RangeError('Valor em centavos precisa ser inteiro');
  return brl.format(cents / 100);
}

/**
 * Divide um total em parcelas inteiras de centavos.
 * A diferença de arredondamento vai para a primeira parcela, como fazem as faturas de cartão.
 * A soma das parcelas é sempre igual ao total.
 */
export function splitInstallments(totalCents: MoneyCents, count: number): MoneyCents[] {
  moneyCentsSchema.parse(totalCents);
  if (!Number.isInteger(count) || count < 1 || count > 72) {
    throw new RangeError('Número de parcelas deve ser inteiro entre 1 e 72');
  }
  const base = Math.floor(totalCents / count);
  const remainder = totalCents - base * count;
  return Array.from({ length: count }, (_, i) => (i === 0 ? base + remainder : base));
}
