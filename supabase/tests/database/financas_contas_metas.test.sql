-- Fase 5: pagar conta, desfazer e aportes em metas (pgTAP).
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into auth.users (id, email, aud, role) values ('11111111-1111-1111-1111-111111111111', 'dona@teste.local', 'authenticated', 'authenticated');
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;
insert into public.financial_accounts (id, name, opening_balance_cents) values ('a1111111-0000-0000-0000-000000000001', 'Corrente', 100000),
  ('a1111111-0000-0000-0000-000000000002', 'Poupança', 0);
insert into public.bills (id, kind, description, amount_cents, due_date) values ('b1111111-0000-0000-0000-000000000001', 'payable', 'Luz', 15000, '2026-12-10');

select lives_ok($$ select public.pay_bill('b1111111-0000-0000-0000-000000000001', 'a1111111-0000-0000-0000-000000000001', '2026-12-09', 15500) $$, 'paga a conta');
select is((select balance_cents::int from public.account_balances where name = 'Corrente'), 84500, 'lançamento sai da conta com o valor pago');
select ok((select paid_at is not null and paid_transaction_id is not null from public.bills), 'conta marcada como paga');
select throws_ok($$ select public.pay_bill('b1111111-0000-0000-0000-000000000001', 'a1111111-0000-0000-0000-000000000001', '2026-12-09', 15500) $$,
  '23514', null, 'não paga duas vezes');
select lives_ok($$ select public.unpay_bill('b1111111-0000-0000-0000-000000000001') $$, 'desfaz o pagamento');
select is((select balance_cents::int from public.account_balances where name = 'Corrente'), 100000, 'saldo volta ao desfazer');

insert into public.savings_goals (id, name, target_cents, monthly_plan_cents) values ('91111111-0000-0000-0000-000000000001', 'Viagem', 500000, 50000);
select lives_ok($$ select public.add_goal_contribution('91111111-0000-0000-0000-000000000001', 30000, '2026-12-05', 'a1111111-0000-0000-0000-000000000001', 'a1111111-0000-0000-0000-000000000002') $$, 'aporte com transferência');
select is((select balance_cents::int from public.account_balances where name = 'Poupança'), 30000, 'transferência chega na poupança');
select throws_ok($$ select public.add_goal_contribution('91111111-0000-0000-0000-000000000001', 1000, '2026-12-05', 'a1111111-0000-0000-0000-000000000001', null) $$,
  '23514', null, 'transferência pela metade é recusada');

reset role;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","client_id":"claude"}', true);
set local role authenticated;
select throws_ok($$ select public.add_goal_contribution('91111111-0000-0000-0000-000000000001', 1000, '2026-12-05', null, null) $$,
  '42501', null, 'IA não registra aporte');

select * from finish();
rollback;
