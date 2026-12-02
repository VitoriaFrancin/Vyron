-- Fase 5: compra parcelada (pgTAP).
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email, aud, role) values ('11111111-1111-1111-1111-111111111111', 'dona@teste.local', 'authenticated', 'authenticated');
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;
insert into public.credit_cards (id, name, closing_day, due_day) values ('c1111111-0000-0000-0000-000000000001', 'Cartão', 3, 10);

select lives_ok($$ select public.create_card_installments('c1111111-0000-0000-0000-000000000001', 'Geladeira', 10000, '2027-01-31', null, '{casa}', null,
  '[{"n":1,"cents":3334,"statement":"2027-02","date":"2027-01-31"},{"n":2,"cents":3333,"statement":"2027-03","date":"2027-02-28"},{"n":3,"cents":3333,"statement":"2027-04","date":"2027-03-31"}]') $$,
  'grava compra parcelada');
select is((select count(*)::int from public.financial_transactions where installment_plan_id is not null), 3, 'três parcelas');
select is((select string_agg(statement_key, ',' order by installment_no) from public.financial_transactions), '2027-02,2027-03,2027-04', 'faturas consecutivas');
select throws_ok($$ select public.create_card_installments('c1111111-0000-0000-0000-000000000001', 'X', 10000, '2027-01-31', null, null, null,
  '[{"n":1,"cents":5000,"statement":"2027-02","date":"2027-01-31"},{"n":2,"cents":4000,"statement":"2027-03","date":"2027-02-28"}]') $$,
  '23514', null, 'soma diferente do total é recusada');
select throws_ok($$ select public.create_card_installments('c1111111-0000-0000-0000-000000000001', 'X', 10000, '2027-01-31', null, null, null,
  '[{"n":1,"cents":5000,"statement":"2027-02","date":"2027-01-31"},{"n":2,"cents":5000,"statement":"2027-05","date":"2027-02-28"}]') $$,
  '23514', null, 'faturas pulando mês são recusadas');

reset role;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","client_id":"claude"}', true);
set local role authenticated;
select throws_ok($$ select public.create_card_installments('c1111111-0000-0000-0000-000000000001', 'X', 10000, '2027-01-31', null, null, null,
  '[{"n":1,"cents":5000,"statement":"2027-02","date":"2027-01-31"},{"n":2,"cents":5000,"statement":"2027-03","date":"2027-02-28"}]') $$,
  '42501', null, 'IA não cria compra parcelada');

select * from finish();
rollback;
