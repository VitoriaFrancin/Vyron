-- Assinaturas (pgTAP).
begin;
create extension if not exists pgtap with schema extensions;
select plan(2);

insert into auth.users (id, email, aud, role) values ('cccccccc-0000-0000-0000-000000000001', 'as@teste.local', 'authenticated', 'authenticated');
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-000000000001","role":"authenticated"}', true);
set local role authenticated;

insert into public.financial_accounts (id, name, kind) values ('cccccccc-0000-0000-0000-0000000000a1', 'Conta', 'checking');
select lives_ok($$ insert into public.recurring_rules (type, description, amount_cents, day_of_month, account_id, start_date, subscription)
  values ('expense', 'Netflix', 4490, 12, 'cccccccc-0000-0000-0000-0000000000a1', current_date, true) $$, 'despesa pode ser assinatura');
select throws_ok($$ insert into public.recurring_rules (type, description, amount_cents, day_of_month, account_id, start_date, subscription)
  values ('income', 'Salário', 100000, 5, 'cccccccc-0000-0000-0000-0000000000a1', current_date, true) $$, '23514', null, 'receita não é assinatura');

select * from finish();
rollback;
