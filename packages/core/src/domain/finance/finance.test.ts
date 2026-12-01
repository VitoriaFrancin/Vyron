import { describe, expect, it } from 'vitest';

import { availableToSpend, budgetStatus, dailyPace } from './budget.ts';
import { installmentSchedule, statementByKey, statementFor } from './cards.ts';
import { monthlyDates } from './recurrence.ts';
import { transactionInputSchema } from './schemas.ts';
import { importKey, parseAmount, parseCsv, parseDate, parseOfx } from './statement-import.ts';

const d = (iso: string) => {
  const [y, m, dd] = iso.split('-').map(Number);
  return { year: y!, month: m!, day: dd! };
};
const iso = (c: { year: number; month: number; day: number }) => `${c.year}-${String(c.month).padStart(2, '0')}-${String(c.day).padStart(2, '0')}`;

describe('cartão: fatura', () => {
  const card = { closingDay: 3, dueDay: 10 }; // fecha 3, vence 10
  it('compra antes do fechamento cai na fatura que fecha', () => {
    const s = statementFor(card, d('2026-12-02'));
    expect([s.key, iso(s.closing), iso(s.due)]).toEqual(['2026-12', '2026-12-03', '2026-12-10']);
  });
  it('compra no dia do fechamento vai para a próxima', () => {
    expect(statementFor(card, d('2026-12-03')).key).toBe('2027-01');
  });
  it('vencimento antes do fechamento: fatura fecha no mês anterior', () => {
    const c = { closingDay: 28, dueDay: 5 };
    const s = statementByKey(c, '2027-01');
    expect([iso(s.closing), iso(s.due)]).toEqual(['2026-12-28', '2027-01-05']);
    expect(statementFor(c, d('2026-12-27')).key).toBe('2027-01');
    expect(statementFor(c, d('2026-12-28')).key).toBe('2027-02');
  });
  it('dia 31 em mês curto', () => {
    const s = statementByKey({ closingDay: 31, dueDay: 8 }, '2027-03');
    expect(iso(s.closing)).toBe('2027-02-28');
  });
  it('parcelas nas faturas seguintes, centavos na primeira', () => {
    expect(installmentSchedule({ closingDay: 3, dueDay: 10 }, d('2026-12-05'), 100000, 3)).toEqual([
      { n: 1, cents: 33334, statement: '2027-01' },
      { n: 2, cents: 33333, statement: '2027-02' },
      { n: 3, cents: 33333, statement: '2027-03' },
    ]);
  });
});

describe('recorrência mensal', () => {
  it('dia 31 cai no último dia dos meses curtos', () => {
    expect(monthlyDates(31, d('2027-01-01'), d('2027-04-30')).map(iso)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
  });
  it('respeita início e fim', () => {
    expect(monthlyDates(5, d('2026-11-01'), d('2027-03-31'), d('2026-12-01'), d('2027-02-10')).map(iso)).toEqual(['2026-12-05', '2027-01-05', '2027-02-05']);
  });
});

describe('orçamento e disponível', () => {
  it('sobra, ritmo e dia do estouro', () => {
    // dia 10 de um mês de 31 dias, R$ 500 gastos de R$ 800
    const s = budgetStatus(80000, 50000, d('2026-12-10'));
    expect(s.remainingCents).toBe(30000);
    expect(s.projectedCents).toBe(155000);
    expect(s.level).toBe('warn');
    expect(s.overflowDay).toBe(16);
  });
  it('estourado e tranquilo', () => {
    expect(budgetStatus(80000, 90000, d('2026-12-10')).level).toBe('over');
    expect(budgetStatus(80000, 10000, d('2026-12-10'))).toMatchObject({ level: 'ok', overflowDay: null });
  });
  it('início do mês mistura com o mês anterior', () => {
    expect(dailyPace(70000, 1, 2000)).toBe(70000 / 7 + (2000 * 6) / 7);
    expect(dailyPace(70000, 1, null)).toBe(70000);
    expect(dailyPace(70000, 10, 2000)).toBe(7000);
  });
  it('disponível para gastar e previsão do fim do mês', () => {
    const r = availableToSpend(
      { accountsBalanceCents: 500000, payablesCents: 120000, cardDueCents: 150000, receivablesCents: 50000, goalsContributionCents: 30000, variableSpentCents: 100000 },
      d('2026-12-10'),
    );
    expect(r.availableCents).toBe(250000);
    expect(r.remainingDays).toBe(21);
    expect(r.projectedSpendCents).toBe(210000);
    expect(r.projectedEndCents).toBe(40000);
  });
});

describe('importação de extrato', () => {
  it('valores e datas no formato brasileiro', () => {
    expect([parseAmount('1.234,56'), parseAmount('-120,5'), parseAmount('R$ 50'), parseAmount('1234.56'), parseAmount('(30,00)'), parseAmount('abc')]).toEqual([
      123456, -12050, 5000, 123456, -3000, null,
    ]);
    expect([parseDate('01/12/2026'), parseDate('1/2/26'), parseDate('2026-12-01'), parseDate('dez')]).toEqual(['2026-12-01', '2026-02-01', '2026-12-01', null]);
  });
  it('OFX', () => {
    const ofx = `OFXHEADER:100\nDATA:OFXSGML\n<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261201120000[-3:BRT]<TRNAMT>-120.50<FITID>abc123<MEMO>Supermercado Pão Doce</STMTTRN>
<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261205<TRNAMT>3500.00<FITID>abc124<NAME>Salário</STMTTRN>
</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;
    expect(parseOfx(ofx)).toEqual([
      { date: '2026-12-01', amountCents: -12050, description: 'Supermercado Pão Doce', externalId: 'abc123' },
      { date: '2026-12-05', amountCents: 350000, description: 'Salário', externalId: 'abc124' },
    ]);
  });
  it('CSV com ; e valor único (estilo Nubank)', () => {
    const r = parseCsv('Data;Valor;Identificador;Descrição\n01/12/2026;-45,90;x1;"iFood; pedido 22"\n02/12/2026;1.000,00;x2;Pix recebido');
    expect(r.error).toBeNull();
    expect(r.rows).toEqual([
      { date: '2026-12-01', amountCents: -4590, description: 'iFood; pedido 22', externalId: 'x1' },
      { date: '2026-12-02', amountCents: 100000, description: 'Pix recebido', externalId: 'x2' },
    ]);
  });
  it('CSV com colunas de entrada e saída', () => {
    const r = parseCsv('data,histórico,entrada,saída\n2026-12-03,Padaria,,"12,00"\n2026-12-04,Reembolso,"30,00",');
    expect(r.rows.map((x) => x.amountCents)).toEqual([-1200, 3000]);
  });
  it('CSV sem as colunas necessárias', () => {
    expect(parseCsv('a;b\n1;2').error).toMatch(/colunas/);
  });
  it('chave de duplicidade', () => {
    expect(importKey({ date: '2026-12-01', amountCents: -100, description: 'Padaria  Pão', externalId: null })).toBe('2026-12-01|-100|padaria pao');
    expect(importKey({ date: '2026-12-01', amountCents: -100, description: 'x', externalId: 'F1' })).toBe('id:F1');
  });
});

describe('lançamento', () => {
  const base = { type: 'expense', amount_cents: 12000, description: 'Mercado', date: '2026-12-01' } as const;
  it('conta ou cartão, nunca os dois', () => {
    expect(transactionInputSchema.safeParse({ ...base, account_id: '00000000-0000-4000-8000-000000000001' }).success).toBe(true);
    expect(transactionInputSchema.safeParse({ ...base }).success).toBe(false);
    expect(
      transactionInputSchema.safeParse({ ...base, account_id: '00000000-0000-4000-8000-000000000001', card_id: '00000000-0000-4000-8000-000000000002' }).success,
    ).toBe(false);
  });
  it('parcelas só no cartão; transferência precisa de destino diferente', () => {
    expect(transactionInputSchema.safeParse({ ...base, account_id: '00000000-0000-4000-8000-000000000001', installments: 3 }).success).toBe(false);
    expect(transactionInputSchema.safeParse({ ...base, card_id: '00000000-0000-4000-8000-000000000002', installments: 3 }).success).toBe(true);
    const t = { ...base, type: 'transfer', account_id: '00000000-0000-4000-8000-000000000001' };
    expect(transactionInputSchema.safeParse({ ...t, to_account_id: '00000000-0000-4000-8000-000000000001' }).success).toBe(false);
  });
  it('tags normalizadas', () => {
    const r = transactionInputSchema.parse({ ...base, account_id: '00000000-0000-4000-8000-000000000001', tags: ['Viagem-SP'] });
    expect(r.tags).toEqual(['viagem-sp']);
  });
});
