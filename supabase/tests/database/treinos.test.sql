-- Fase 7: treinos (pgTAP).
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email, aud, role) values
  ('11111111-1111-1111-1111-111111111111', 'dona@teste.local', 'authenticated', 'authenticated'),
  ('22222222-2222-2222-2222-222222222222', 'outra@teste.local', 'authenticated', 'authenticated');

select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
set local role authenticated;
insert into public.exercises (name, muscle_group, kind) values ('Exercício da outra', 'Outros', 'strength');

reset role;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;
select ok((select count(*) from public.exercises where user_id is null) >= 50, 'biblioteca disponível');
select is((select count(*)::int from public.exercises where name = 'Exercício da outra'), 0, 'não vê exercício de outra usuária');
insert into public.exercises (id, name, muscle_group, kind) values ('e1111111-0000-0000-0000-000000000001', 'Meu exercício', 'Outros', 'strength');
select is((select user_id from public.exercises where name = 'Meu exercício'), '11111111-1111-1111-1111-111111111111'::uuid, 'exercício próprio fica com a dona');
update public.exercises set name = 'Alterado' where name = 'Supino reto com barra';
select is((select count(*)::int from public.exercises where name = 'Supino reto com barra'), 1, 'não altera a biblioteca');

insert into public.workout_templates (id, name, weekdays, reminder_time) values ('f1111111-0000-0000-0000-000000000001', 'Treino A', '{1,3}', '07:00');
insert into public.workout_sessions (id, template_id, name, local_date) values ('51111111-0000-0000-0000-000000000001', 'f1111111-0000-0000-0000-000000000001', 'Treino A', '2026-12-02');
insert into public.workout_sets (session_id, exercise_id, slot, set_no, reps, weight_kg, done) values ('51111111-0000-0000-0000-000000000001', 'e1111111-0000-0000-0000-000000000001', 0, 1, 10, 40, true);
select throws_ok($$ insert into public.workout_sets (session_id, exercise_id, slot, set_no, reps, weight_kg) values ('51111111-0000-0000-0000-000000000001', 'e1111111-0000-0000-0000-000000000001', 0, 1, 8, 42) $$,
  '23505', null, 'mesma série não duplica');
insert into public.reminders (workout_id, remind_at) values ('f1111111-0000-0000-0000-000000000001', now() + interval '1 day');
select is((select count(*)::int from public.reminders where workout_id is not null), 1, 'lembrete de treino');

reset role;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","client_id":"claude"}', true);
set local role authenticated;
select is((select count(*)::int from public.workout_sessions), 0, 'IA não lê treinos');
select is((select count(*)::int from public.exercises), 0, 'IA não lê exercícios');
select throws_ok($$ insert into public.workout_templates (name) values ('IA') $$, '42501', null, 'IA não cria ficha');

select * from finish();
rollback;
