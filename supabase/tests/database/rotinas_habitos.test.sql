-- Fase 3: hábitos, rotinas e lembretes (pgTAP).
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into auth.users (id, email, aud, role) values
  ('11111111-1111-1111-1111-111111111111', 'dona@teste.local', 'authenticated', 'authenticated'),
  ('22222222-2222-2222-2222-222222222222', 'outra@teste.local', 'authenticated', 'authenticated');

select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
set local role authenticated;
insert into public.habits (id, name, kind) values ('aaaaaaaa-0000-0000-0000-000000000002', 'Alheio', 'boolean');

reset role;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

select is((select count(*)::int from public.habits), 0, 'não vê hábitos de outra usuária');
select throws_ok(
  $$ insert into public.habit_logs (habit_id, local_date) values ('aaaaaaaa-0000-0000-0000-000000000002', current_date) $$,
  '23503', null, 'não registra em hábito de outra usuária');
select throws_ok($$ insert into public.habits (name, kind, target) values ('Água', 'quantity', 8) $$, '23514', null, 'quantidade exige unidade');
select throws_ok($$ insert into public.habits (name, kind, target) values ('Ler', 'boolean', 3) $$, '23514', null, 'sim/não tem meta 1');
select throws_ok($$ insert into public.habits (name, kind, weekdays) values ('x', 'boolean', '{7}') $$, '23514', null, 'dia da semana inválido');

insert into public.habits (id, name, kind, target, unit) values ('aaaaaaaa-0000-0000-0000-000000000001', 'Água', 'quantity', 8, 'copos');
insert into public.habit_logs (habit_id, local_date, value) values ('aaaaaaaa-0000-0000-0000-000000000001', current_date, 3);
select throws_ok(
  $$ insert into public.habit_logs (habit_id, local_date, value) values ('aaaaaaaa-0000-0000-0000-000000000001', current_date, 1) $$,
  '23505', null, 'um registro por hábito por dia');

select throws_ok($$ insert into public.routines (name, weekdays, reminder) values ('Manhã', '{1,2,3,4,5}', true) $$, '23514', null, 'lembrete de rotina exige horário');
insert into public.routines (id, name, weekdays, start_time, reminder) values ('bbbbbbbb-0000-0000-0000-000000000001', 'Manhã', '{1,2,3,4,5}', '06:30', true);
insert into public.routine_items (id, routine_id, title) values ('cccccccc-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000001', 'Beber água');
select lives_ok(
  $$ insert into public.routine_item_logs (item_id, local_date) values ('cccccccc-0000-0000-0000-000000000001', current_date) $$,
  'marca passo da rotina no dia');
select throws_ok(
  $$ insert into public.reminders (routine_id, habit_id, remind_at) values ('bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', now()) $$,
  '23514', null, 'lembrete aponta para um alvo só');

reset role;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","client_id":"claude"}', true);
set local role authenticated;
select throws_ok($$ insert into public.daily_summaries (local_date, content, source) values (current_date, 'x', 'ai') $$, '42501', null, 'conector MCP não grava o resumo do dia');

reset role;
select * from finish();
rollback;
