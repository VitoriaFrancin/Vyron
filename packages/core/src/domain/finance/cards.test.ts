import { describe, expect, it } from 'vitest';

import { installmentProgress } from './cards.ts';

describe('parcelamentos', () => {
  const cycle = { closingDay: 2, dueDay: 9 };
  const rows = [3, 4, 5, 6].map((no, i) => ({ installment_no: no, statement_key: `2027-0${i + 1}`, amount_cents: 50168 }));
  it('conta as anteriores como pagas e acha a parcela em aberto', () => {
    const p = installmentProgress({ installments: 6 }, rows, cycle, { year: 2026, month: 12, day: 22 });
    expect(p.paid).toBe(2);
    expect(p.current?.no).toBe(3);
    expect(p.remainingCents).toBe(4 * 50168);
    expect(p.endKey).toBe('2027-04');
  });
  it('fatura vencida ou paga conta como paga', () => {
    const p = installmentProgress({ installments: 6 }, rows, cycle, { year: 2027, month: 1, day: 20 }, new Set(['2027-02']));
    expect(p.paid).toBe(4); // 1, 2, 3 (venceu 09/01) e 4 (fatura paga)
    expect(p.current?.no).toBe(5);
    expect(installmentProgress({ installments: 6 }, rows, cycle, { year: 2027, month: 5, day: 1 }).done).toBe(true);
  });
});
