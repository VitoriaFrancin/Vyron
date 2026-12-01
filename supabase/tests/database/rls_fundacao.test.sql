-- Testes de RLS da fundação (pgTAP). Rodar: supabase test db
-- Simula: sessão do app (sem client_id), token do Claude (com client_id), outra usuária e anônimo.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id, email, aud, role) values
  ('11111111-1111-1111-1111-111111111111', 'dona@teste.local', 'authenticated', 'authenticated'),
  ('22222222-2222-2222-2222-222222222222', 'outra@teste.local', 'authenticated', 'authenticated');
insert into public.consents (user_id, kind, version, granted)
  values ('22222222-2222-2222-2222-222222222222', 'terms', 'v1', true);

select is((select count(*)::int from public.profiles), 2, 'cadastro cria perfil automaticamente');

-- 1) Sessão do app -------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

select is((select count(*)::int from public.consents), 0, 'app não vê consentimentos de outra usuária');
insert into public.audit_logs (action, actor) values ('teste', 'system');
select is((select actor from public.audit_logs order by id desc limit 1), 'user', 'auditoria ignora ator informado pelo pedido');
select throws_ok($$ update public.profiles set timezone = 'Lua/Base' $$, '23514', null, 'fuso horário inválido é recusado');
select lives_ok($$ insert into public.push_tokens (platform, token) values ('android', repeat('t', 40)) $$, 'app registra aparelho');

-- 2) Token do Claude (cliente OAuth) ---------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","client_id":"claude-teste"}', true);
set local role authenticated;

select lives_ok(
  $$ insert into public.ai_pending_actions (tool, payload, payload_hash, summary)
     values ('finance_register_transaction', '{"valor":12000}', repeat('a', 64), 'Despesa R$ 120') $$,
  'IA propõe ação');
update public.ai_pending_actions set status = 'confirmed';
select is((select status from public.ai_pending_actions limit 1), 'pending', 'IA não consegue autoconfirmar');
select throws_ok($$ insert into public.ai_module_permissions (module, can_read) values ('finance', true) $$,
  '42501', null, 'IA não altera as próprias permissões');
select throws_ok($$ insert into public.consents (kind, version, granted) values ('health_data', 'v1', true) $$,
  '42501', null, 'IA não registra consentimento');
select throws_ok(
  $$ insert into public.ai_pending_actions (tool, payload, payload_hash, summary, status)
     values ('x', '{}', repeat('b', 64), 'y', 'confirmed') $$,
  '42501', null, 'IA não insere ação já confirmada');
select throws_ok($$ insert into public.push_tokens (platform, token) values ('android', repeat('u', 40)) $$,
  '42501', null, 'IA não registra aparelho');
insert into public.audit_logs (action, actor) values ('teste-ia', 'user');
select is((select actor || '/' || client_id from public.audit_logs order by id desc limit 1), 'ai/claude-teste',
  'auditoria identifica a IA pelo token');

-- 3) App decide ----------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

update public.ai_pending_actions set status = 'confirmed';
select is((select status from public.ai_pending_actions limit 1), 'confirmed', 'app confirma a ação');
select throws_ok($$ update public.ai_pending_actions set status = 'rejected' $$, '23514', null,
  'decisão tomada não pode ser alterada');

-- 4) Outra usuária -------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
set local role authenticated;

select is((select count(*)::int from public.ai_pending_actions), 0, 'outra usuária não vê ações alheias');
select is((select count(*)::int from public.audit_logs), 0, 'outra usuária não vê auditoria alheia');

-- 5) Anônimo -------------------------------------------------------------------------------
reset role;
set local role anon;
select is((select count(*)::int from public.profiles), 0, 'anônimo não vê perfis');

reset role;
select * from finish();
rollback;
