-- Hábitos: ícone, cor e nota do dia (pgTAP).
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into auth.users (id, email, aud, role) values ('bbbbbbbb-0000-0000-0000-000000000001', 'hv@teste.local', 'authenticated', 'authenticated');
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-000000000001","role":"authenticated"}', true);
set local role authenticated;

insert into public.habits (id, name, kind, icon, color) values ('bbbbbbbb-0000-0000-0000-0000000000a1', 'Ler', 'boolean', 'book-open', 'teal');
select lives_ok($$ insert into public.habit_logs (habit_id, local_date, value, note) values ('bbbbbbbb-0000-0000-0000-0000000000a1', current_date, 0, 'sem tempo') $$, 'nota com valor 0');
select throws_ok($$ update public.habits set icon = 'https://x' $$, '23514', null, 'ícone só aceita chave');
select throws_ok($$ update public.habits set color = '#fff' $$, '23514', null, 'cor só aceita chave');
select throws_ok($$ update public.habit_logs set note = repeat('a', 501) $$, '23514', null, 'nota limitada');

select * from finish();
rollback;
