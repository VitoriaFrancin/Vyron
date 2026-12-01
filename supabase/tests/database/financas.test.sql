-- Fase 5: finanças (pgTAP).
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, email, aud, role) values
  ('11111111-1111-1111-1111-111111111111', 'dona@teste.local', 'authenticated', 'authenticated'),
  ('22222222-2222-2222-2222-222222222222', 'outra@teste.local', 'authenticated', 'authenticated');

select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
set local role authenticated;
insert into public.financial_accounts (id, name) values ('a2222222-0000-0000-0000-000000000001', 'Conta alheia');

reset role;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

select public.seed_financial_categories();
select ok((select count(*) from public.financial_categories) > 20, 'categorias iniciais criadas');
select public.seed_financial_categories();
select ok((select count(*) from public.financial_categories where parent_id is null and name = 'Moradia') = 1, 'semente não duplica');
select is((select count(*)::int from public.financial_accounts), 0, 'não vê contas de outra usuária');

insert into public.financial_accounts (id, name, opening_balance_cents) values ('a1111111-0000-0000-0000-000000000001', 'Corrente', 100000),
  ('a1111111-0000-0000-0000-000000000002', 'Poupança', 0);
insert into public.credit_cards (id, name, closing_day, due_day) values ('c1111111-0000-0000-0000-000000000001', 'Cartão', 3, 10);

insert into public.financial_transactions (type, amount_cents, description, date, account_id) values ('expense', 12000, 'Mercado', '2026-12-01', 'a1111111-0000-0000-0000-000000000001');
insert into public.financial_transactions (type, amount_cents, description, date, account_id) values ('income', 500000, 'Salário', '2026-12-05', 'a1111111-0000-0000-0000-000000000001');
insert into public.financial_transactions (type, amount_cents, description, date, account_id, to_account_id) values ('transfer', 50000, 'Reserva', '2026-12-06', 'a1111111-0000-0000-0000-000000000001', 'a1111111-0000-0000-0000-000000000002');
insert into public.financial_transactions (type, amount_cents, description, date, card_id, statement_key) values ('expense', 30000, 'Tênis', '2026-12-02', 'c1111111-0000-0000-0000-000000000001', '2026-12');
insert into public.financial_transactions (type, amount_cents, description, date, account_id, card_id, statement_key) values ('card_payment', 10000, 'Pagamento fatura', '2026-12-10', 'a1111111-0000-0000-0000-000000000001', 'c1111111-0000-0000-0000-000000000001', '2026-12');

select is((select balance_cents::int from public.account_balances where name = 'Corrente'), 100000 - 12000 + 500000 - 50000 - 10000, 'saldo da conta corrente');
select is((select balance_cents::int from public.account_balances where name = 'Poupança'), 50000, 'transferência chega na poupança');
select is((select open_cents::int from public.card_statements where statement_key = '2026-12'), 20000, 'fatura: compras menos pagamentos');

select throws_ok($$ insert into public.financial_transactions (type, amount_cents, description, date, card_id) values ('expense', 100, 'x', '2026-12-01', 'c1111111-0000-0000-0000-000000000001') $$,
  '23514', null, 'despesa no cartão exige fatura');
select throws_ok($$ insert into public.financial_transactions (type, amount_cents, description, date, card_id, statement_key) values ('income', 100, 'x', '2026-12-01', 'c1111111-0000-0000-0000-000000000001', '2026-12') $$,
  '23514', null, 'receita não entra no cartão');
select throws_ok($$ insert into public.financial_transactions (type, amount_cents, description, date, account_id) values ('expense', 0, 'x', '2026-12-01', 'a1111111-0000-0000-0000-000000000001') $$,
  '23514', null, 'valor zero recusado');
select throws_ok($$ insert into public.financial_transactions (type, amount_cents, description, date, account_id) values ('expense', 100, 'x', '2026-12-01', 'a2222222-0000-0000-0000-000000000001') $$,
  '23503', null, 'não lança em conta de outra usuária');
insert into public.financial_transactions (type, amount_cents, description, date, account_id, import_key) values ('expense', 100, 'Padaria', '2026-12-01', 'a1111111-0000-0000-0000-000000000001', 'id:F1');
select throws_ok($$ insert into public.financial_transactions (type, amount_cents, description, date, account_id, import_key) values ('expense', 100, 'Padaria', '2026-12-01', 'a1111111-0000-0000-0000-000000000001', 'id:F1') $$,
  '23505', null, 'mesmo lançamento importado duas vezes é recusado');
select throws_ok($$ insert into public.financial_categories (kind, name, parent_id) select 'expense', 'Neta', id from public.financial_categories where name = 'Mercado' $$,
  '23514', null, 'subcategoria tem um nível só');

-- IA (cliente OAuth): lê, mas não escreve finanças
reset role;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","client_id":"claude"}', true);
set local role authenticated;
select ok((select count(*) from public.financial_transactions) > 0, 'IA autorizada consegue ler');
select throws_ok($$ insert into public.financial_transactions (type, amount_cents, description, date, account_id) values ('expense', 100, 'x', '2026-12-01', 'a1111111-0000-0000-0000-000000000001') $$,
  '42501', null, 'IA não registra despesa direto no banco');

reset role;
select * from finish();
rollback;
