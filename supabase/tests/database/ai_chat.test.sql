-- Chat interno: histórico só visível ao app; o conector MCP (client_id) não lê conversas.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into auth.users (id, email, aud, role) values
  ('11111111-1111-1111-1111-111111111111', 'dona@teste.local', 'authenticated', 'authenticated');

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;
insert into public.ai_conversations (id, title) values ('eeeeeeee-0000-0000-0000-000000000001', 'Teste');
insert into public.ai_messages (conversation_id, role, content) values ('eeeeeeee-0000-0000-0000-000000000001', 'user', 'oi');
select throws_ok($$ update public.ai_messages set content = 'adulterado' $$, '42501', null, 'mensagens não podem ser alteradas');
select throws_ok(
  $$ insert into public.ai_messages (conversation_id, role, content, tool_call_id) values ('eeeeeeee-0000-0000-0000-000000000001', 'tool', 'x', 'id-inválido!') $$,
  '23514', null, 'id de chamada de ferramenta inválido é recusado');

reset role;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","client_id":"claude"}', true);
set local role authenticated;
select is((select count(*)::int from public.ai_messages), 0, 'conector MCP não lê o histórico do chat');
select throws_ok($$ insert into public.ai_conversations (title) values ('x') $$, '42501', null, 'conector MCP não cria conversas');

reset role;
select * from finish();
rollback;
