-- Teste de RLS da fundação. Desfaz tudo no final (raise exception).
do $$
declare
  me uuid := (select id from auth.users order by created_at limit 1);
  other uuid := gen_random_uuid();
  act uuid;
  n int;
  t text;
  results text[] := '{}';
begin
  insert into auth.users (id, email, aud, role) values (other, 'outro@teste.local', 'authenticated', 'authenticated');
  insert into public.consents (user_id, kind, version, granted) values (other, 'terms', 'v1', true);

  perform set_config('request.jwt.claims', json_build_object('sub', me, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.consents; results := results || ('app vê consentimentos de outro: ' || n);
  insert into public.audit_logs (action, actor) values ('teste', 'system');
  select actor into t from public.audit_logs order by id desc limit 1;
  results := results || ('auditoria pelo app pedindo ator=system, gravado: ' || t);
  begin
    update public.profiles set timezone = 'Lua/Base' where id = me;
    results := results || 'fuso inválido aceito: FALHA'::text;
  exception when check_violation then results := results || 'fuso inválido: recusado'::text; end;

  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', me, 'role', 'authenticated', 'client_id', 'claude-teste')::text, true);
  set local role authenticated;
  insert into public.ai_pending_actions (tool, payload, payload_hash, summary)
    values ('finance_register_transaction', '{"valor":12000}', repeat('a', 64), 'Despesa R$ 120') returning id into act;
  update public.ai_pending_actions set status = 'confirmed' where id = act;
  get diagnostics n = row_count; results := results || ('IA tenta se autoconfirmar, linhas: ' || n);
  begin
    insert into public.ai_module_permissions (module, can_read) values ('finance', true);
    results := results || 'IA altera permissões: FALHA'::text;
  exception when insufficient_privilege then results := results || 'IA altera permissões: recusado'::text; end;
  begin
    insert into public.consents (kind, version, granted) values ('health_data', 'v1', true);
    results := results || 'IA registra consentimento: FALHA'::text;
  exception when insufficient_privilege then results := results || 'IA registra consentimento: recusado'::text; end;
  insert into public.audit_logs (action, actor) values ('teste-ia', 'user');
  select actor || '/' || coalesce(client_id, '-') into t from public.audit_logs order by id desc limit 1;
  results := results || ('auditoria pela IA fingindo ser usuária: ' || t);
  begin
    insert into public.ai_pending_actions (tool, payload, payload_hash, summary, status)
      values ('x', '{}', repeat('b', 64), 'y', 'confirmed');
    results := results || 'IA insere já confirmada: FALHA'::text;
  exception when insufficient_privilege then results := results || 'IA insere já confirmada: recusado'::text; end;

  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', me, 'role', 'authenticated')::text, true);
  set local role authenticated;
  update public.ai_pending_actions set status = 'confirmed' where id = act;
  get diagnostics n = row_count; results := results || ('app confirma, linhas: ' || n);
  begin
    update public.ai_pending_actions set status = 'rejected' where id = act;
    results := results || 'mudar decisão: FALHA'::text;
  exception when check_violation then results := results || 'mudar decisão já tomada: recusado'::text; end;

  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', other, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.ai_pending_actions; results := results || ('outro usuário vê ações: ' || n);
  select count(*) into n from public.audit_logs; results := results || ('outro usuário vê auditoria: ' || n);

  reset role;
  set local role anon;
  select count(*) into n from public.profiles; results := results || ('anônimo vê perfis: ' || n);

  reset role;
  raise exception E'RESULTADOS (tudo desfeito):\n%', array_to_string(results, E'\n');
end $$;
