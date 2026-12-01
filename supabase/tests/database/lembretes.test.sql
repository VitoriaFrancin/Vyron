-- Testes dos lembretes e do segredo do agendador (pgTAP).
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email, aud, role) values
  ('11111111-1111-1111-1111-111111111111', 'dona@teste.local', 'authenticated', 'authenticated');

select is((select count(*)::int from vault.secrets where name = 'cron_secret'), 1, 'segredo do agendador existe no Vault');
select is((select count(*)::int from cron.job where jobname = 'reminders-dispatch'), 1, 'agendamento a cada minuto existe');

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

select throws_ok($$ select public.verify_cron_secret('qualquer') $$, '42501', null, 'usuária não consegue testar o segredo do agendador');
select throws_ok($$ select decrypted_secret from vault.decrypted_secrets $$, '42501', null, 'usuária não lê o Vault');

insert into public.tasks (id, title, due_date) values ('cccccccc-0000-0000-0000-000000000001', 'Pagar conta', current_date + 1);
insert into public.reminders (task_id, remind_at, offset_minutes) values ('cccccccc-0000-0000-0000-000000000001', now() + interval '1 day', 60);
select throws_ok(
  $$ insert into public.reminders (task_id, remind_at) values ('cccccccc-0000-0000-0000-000000000001', now() + interval '2 days') $$,
  '23505', null, 'só um lembrete pendente por tarefa');
select throws_ok(
  $$ insert into public.reminders (task_id, remind_at, offset_minutes) values ('cccccccc-0000-0000-0000-000000000001', now(), 99999) $$,
  '23514', null, 'antecedência acima de 7 dias é recusada');

reset role;
select * from finish();
rollback;
