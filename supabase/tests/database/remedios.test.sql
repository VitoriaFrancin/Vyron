-- Fase 6: remédios (pgTAP).
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into auth.users (id, email, aud, role) values ('11111111-1111-1111-1111-111111111111', 'dona@teste.local', 'authenticated', 'authenticated');
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

select throws_ok($$ insert into public.medications (name, dose, times, start_date) values ('Vit D', '1 cápsula', '{08:00}', '2026-12-01') $$,
  '42501', null, 'sem consentimento de saúde não cadastra');
insert into public.consents (kind, version, granted) values ('health_data', '1', true);
insert into public.medications (id, name, dose, times, start_date, stock_units) values ('31111111-0000-0000-0000-000000000001', 'Vit D', '1 cápsula', '{08:00,20:00}', '2026-12-01', 10);
select pass('com consentimento cadastra');
select throws_ok($$ insert into public.medications (name, dose, times, start_date) values ('X', '1', '{25:00}', '2026-12-01') $$, '23514', null, 'horário inválido recusado');

select lives_ok($$ select public.mark_dose('31111111-0000-0000-0000-000000000001', '2026-12-02T11:00:00Z', 'taken') $$, 'marca dose como tomada');
select is((select stock_units::int from public.medications), 9, 'tomar desconta do estoque');
select lives_ok($$ select public.mark_dose('31111111-0000-0000-0000-000000000001', '2026-12-02T11:00:00Z', 'skipped') $$, 'muda para pulada');
select is((select stock_units::int from public.medications), 10, 'desfazer devolve ao estoque');
select is((select count(*)::int from public.medication_doses), 1, 'uma linha por dose');
select throws_ok($$ update public.medication_doses set notified_at = now() $$, '42501', null, 'app não mexe no estado de notificação');
select throws_ok($$ update public.medications set refill_alerted_on = now() $$, '42501', null, 'app não mexe no aviso de recompra');

insert into public.consents (kind, version, granted) values ('health_data', '1', false);
select throws_ok($$ select public.mark_dose('31111111-0000-0000-0000-000000000001', '2026-12-02T23:00:00Z', 'taken') $$, '42501', null, 'consentimento revogado bloqueia novas marcações');

reset role;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","client_id":"claude"}', true);
set local role authenticated;
select is((select count(*)::int from public.medications), 0, 'IA não lê remédios');
select is((select count(*)::int from public.medication_doses), 0, 'IA não lê doses');

select * from finish();
rollback;
