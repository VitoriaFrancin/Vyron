-- Fase 8: nutrição (pgTAP).
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, email, aud, role) values ('11111111-1111-1111-1111-111111111111', 'dona@teste.local', 'authenticated', 'authenticated');
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

select is((select count(*)::int from public.foods where source = 'taco'), 597, 'tabela TACO completa');
select is((select kcal::int from public.foods where name = 'Arroz, integral, cozido'), 124, 'valores por 100 g');
select throws_ok($$ insert into public.foods (name, kcal, protein_g, carbs_g, fat_g, source) values ('Falso TACO', 1, 1, 1, 1, 'taco') $$, '42501', null, 'não cria alimento como se fosse da TACO');
insert into public.foods (id, name, kcal, protein_g, carbs_g, fat_g, portion_name, portion_g) values ('f0000000-0000-0000-0000-000000000001', 'Whey', 400, 80, 10, 5, '1 scoop', 30);
update public.foods set kcal = 777 where source = 'taco';
select is((select count(*)::int from public.foods where source = 'taco' and kcal = 777), 0, 'não altera a TACO');
insert into public.food_entries (local_date, meal, food_id, name, grams, kcal, protein_g) values ('2026-12-02', 'cafe', 'f0000000-0000-0000-0000-000000000001', 'Whey', 30, 120, 24);
insert into public.water_logs (local_date, ml) values ('2026-12-02', 250);
select is((select sum(kcal)::int from public.food_entries), 120, 'registra no diário');

reset role;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","client_id":"claude"}', true);
set local role authenticated;
select is((select count(*)::int from public.food_entries), 0, 'IA não lê o diário');
select is((select count(*)::int from public.foods), 0, 'IA não lê alimentos');
select throws_ok($$ insert into public.water_logs (local_date, ml) values ('2026-12-02', 250) $$, '42501', null, 'IA não registra água');

select * from finish();
rollback;
