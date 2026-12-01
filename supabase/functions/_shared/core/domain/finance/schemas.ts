import { z } from 'zod';

import { MAX_CENTS } from '../money/money.ts';

const cents = z.number().int().positive('O valor deve ser maior que zero').max(MAX_CENTS);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida');
const tag = z.string().trim().toLowerCase().regex(/^[a-z0-9à-ú_-]{1,30}$/, 'Tag: letras, números, - e _ (até 30)');

/** Lançamento manual. Despesa no cartão usa card_id (e opcionalmente parcelas); o resto usa account_id. */
export const transactionInputSchema = z
  .object({
    type: z.enum(['expense', 'income', 'transfer']),
    amount_cents: cents,
    description: z.string().trim().min(1, 'Informe uma descrição').max(200),
    date: isoDate,
    account_id: z.uuid().nullish(),
    card_id: z.uuid().nullish(),
    to_account_id: z.uuid().nullish(),
    category_id: z.uuid().nullish(),
    installments: z.number().int().min(1).max(48).default(1),
    tags: z.array(tag).max(10).default([]),
    notes: z.string().max(2000).nullish(),
  })
  .refine((t) => (t.card_id ? !t.account_id : Boolean(t.account_id)), { message: 'Escolha uma conta ou um cartão', path: ['account_id'] })
  .refine((t) => !t.card_id || t.type === 'expense', { message: 'No cartão, só despesas', path: ['card_id'] })
  .refine((t) => t.installments === 1 || t.card_id, { message: 'Parcelar só no cartão', path: ['installments'] })
  .refine((t) => t.type !== 'transfer' || (t.to_account_id && t.to_account_id !== t.account_id), {
    message: 'Escolha a conta de destino',
    path: ['to_account_id'],
  });
export type TransactionInput = z.infer<typeof transactionInputSchema>;

export const cardInputSchema = z.object({
  name: z.string().trim().min(1).max(60),
  closing_day: z.number().int().min(1).max(31),
  due_day: z.number().int().min(1).max(31),
  limit_cents: cents.nullish(),
});

export const accountInputSchema = z.object({
  name: z.string().trim().min(1).max(60),
  kind: z.enum(['checking', 'savings', 'cash', 'other']),
  opening_balance_cents: z.number().int().min(-MAX_CENTS).max(MAX_CENTS).default(0),
});
