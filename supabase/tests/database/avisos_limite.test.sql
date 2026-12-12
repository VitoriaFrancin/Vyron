-- Avisos de limite enviados: só o servidor acessa (pgTAP).
begin;
create extension if not exists pgtap with schema extensions;
select plan(2);
insert into auth.users (id, email, aud, role) values ('11111111-1111-1111-1111-111111111111', 'dona@teste.local', 'authenticated', 'authenticated');
insert into public.budget_alerts_sent (user_id, key) values ('11111111-1111-1111-1111-111111111111', '2026-12:x:85');
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.budget_alerts_sent), 0, 'app não lê o registro de avisos');
select throws_ok($$ insert into public.budget_alerts_sent (user_id, key) values ('11111111-1111-1111-1111-111111111111', 'k') $$, '42501', null, 'app não grava o registro de avisos');
select * from finish();
rollback;
