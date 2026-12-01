-- Testes do Planner (pgTAP): regras de tarefas, histórico, isolamento e agenda externa.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id, email, aud, role) values
  ('11111111-1111-1111-1111-111111111111', 'dona@teste.local', 'authenticated', 'authenticated'),
  ('22222222-2222-2222-2222-222222222222', 'outra@teste.local', 'authenticated', 'authenticated');

-- Outra usuária tem um projeto e uma tarefa
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
set local role authenticated;
insert into public.projects (id, name) values ('aaaaaaaa-0000-0000-0000-000000000002', 'Projeto alheio');
insert into public.tasks (id, title) values ('bbbbbbbb-0000-0000-0000-000000000002', 'Tarefa alheia');

-- Dona, pelo app
reset role;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

select is((select count(*)::int from public.tasks), 0, 'não vê tarefas de outra usuária');
select throws_ok(
  $$ insert into public.tasks (title, project_id) values ('x', 'aaaaaaaa-0000-0000-0000-000000000002') $$,
  '23503', null, 'não usa projeto de outra usuária');
select throws_ok(
  $$ insert into public.tasks (title, parent_task_id) values ('x', 'bbbbbbbb-0000-0000-0000-000000000002') $$,
  '23503', null, 'não cria subtarefa em tarefa de outra usuária');

insert into public.tasks (id, title, due_date) values ('cccccccc-0000-0000-0000-000000000001', 'Pagar conta', current_date);
insert into public.tasks (id, title, parent_task_id) values ('cccccccc-0000-0000-0000-000000000002', 'Separar boleto', 'cccccccc-0000-0000-0000-000000000001');
select throws_ok(
  $$ insert into public.tasks (title, parent_task_id) values ('neta', 'cccccccc-0000-0000-0000-000000000002') $$,
  '23514', null, 'subtarefa não tem subtarefas');
select throws_ok($$ insert into public.tasks (title) values ('   ') $$, '23514', null, 'título vazio é recusado');
select throws_ok($$ insert into public.tasks (title, due_time) values ('x', '10:00') $$, '23514', null, 'hora sem data é recusada');

update public.tasks set status = 'done' where id = 'cccccccc-0000-0000-0000-000000000001';
select isnt((select completed_at from public.tasks where id = 'cccccccc-0000-0000-0000-000000000001'), null, 'concluir preenche completed_at');
update public.tasks set status = 'todo' where id = 'cccccccc-0000-0000-0000-000000000001';
select is((select completed_at from public.tasks where id = 'cccccccc-0000-0000-0000-000000000001'), null, 'reabrir limpa completed_at');
select is(
  (select string_agg(coalesce(from_status, '∅') || '→' || to_status || ':' || actor, ',' order by id)
     from public.task_status_history where task_id = 'cccccccc-0000-0000-0000-000000000001'),
  '∅→todo:user,todo→done:user,done→todo:user', 'histórico registra mudanças de status pelo app');
select throws_ok(
  $$ insert into public.task_status_history (user_id, task_id, to_status, actor)
     values ('11111111-1111-1111-1111-111111111111', 'cccccccc-0000-0000-0000-000000000001', 'done', 'user') $$,
  '42501', null, 'histórico não pode ser forjado');

-- Agenda externa e eventos
select throws_ok(
  $$ insert into public.calendar_feeds (name, ical_url) values ('x', 'https://example.com/calendar/ical/x.ics') $$,
  '23514', null, 'agenda externa só aceita endereço do Google Calendar');
insert into public.calendar_feeds (id, name, ical_url) values ('dddddddd-0000-0000-0000-000000000001', 'Google', 'https://calendar.google.com/calendar/ical/abc%40gmail.com/private-1/basic.ics');
select throws_ok(
  $$ insert into public.calendar_events (title, starts_at, ends_at, feed_id, external_uid)
     values ('importado', now(), now(), 'dddddddd-0000-0000-0000-000000000001', 'uid-1') $$,
  '42501', null, 'app não cria evento como se fosse importado');
select lives_ok(
  $$ insert into public.calendar_events (title, starts_at, ends_at, rrule)
     values ('Academia', now(), now() + interval '1 hour', 'FREQ=WEEKLY;BYDAY=MO,WE,FR') $$,
  'cria evento recorrente');
select throws_ok(
  $$ insert into public.calendar_events (title, starts_at, ends_at, rrule) values ('x', now(), now(), 'qualquer coisa') $$,
  '23514', null, 'RRULE malformada é recusada');
select throws_ok(
  $$ insert into public.calendar_events (title, starts_at, ends_at) values ('x', now(), now() - interval '1 hour') $$,
  '23514', null, 'evento não termina antes de começar');

-- Claude (token com client_id): cria tarefa, histórico marca 'ai'; não vê a URL secreta da agenda
reset role;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","client_id":"claude-teste"}', true);
set local role authenticated;
insert into public.tasks (id, title) values ('cccccccc-0000-0000-0000-000000000003', 'Criada pela IA');
select is((select actor from public.task_status_history where task_id = 'cccccccc-0000-0000-0000-000000000003'), 'ai', 'histórico identifica a IA');
select is((select count(*)::int from public.calendar_feeds), 0, 'IA não lê a URL secreta da agenda');

reset role;
select * from finish();
rollback;
