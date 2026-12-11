-- Contas anuais (pgTAP).
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);
insert into auth.users (id, email, aud, role) values ('11111111-1111-1111-1111-111111111111', 'dona@teste.local', 'authenticated', 'authenticated');
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;
select lives_ok($$ insert into public.annual_expenses (name, amount_cents, due_month) values ('IPVA', 252000, 3) $$, 'cadastra conta anual');
select throws_ok($$ insert into public.annual_expenses (name, amount_cents, due_month) values ('X', 100, 13) $$, '23514', null, 'mês inválido recusado');
reset role;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","client_id":"claude"}', true);
set local role authenticated;
select is((select count(*)::int from public.annual_expenses), 0, 'IA não lê');
select throws_ok($$ insert into public.annual_expenses (name, amount_cents, due_month) values ('IA', 100, 1) $$, '42501', null, 'IA não cria');
select * from finish();
rollback;
