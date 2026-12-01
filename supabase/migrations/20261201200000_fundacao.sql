-- Fase 1 — Fundação: perfil, preferências, consentimentos, permissões da IA, auditoria e ações pendentes.
--
-- Regras gerais:
--  * RLS em todas as tabelas; cada linha pertence a um usuário (auth.uid()).
--  * Tokens emitidos para clientes OAuth (ex.: Claude via MCP) carregam o claim `client_id`.
--    Sessões do próprio app não. `private.is_first_party()` usa isso para que a IA nunca
--    confirme as próprias ações nem altere permissões.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

-- Utilitários -----------------------------------------------------------------------------

create function private.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- true quando a requisição vem de uma sessão do próprio app (não de um cliente OAuth).
create function private.is_first_party() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'client_id', '') = ''
$$;
grant execute on function private.is_first_party() to authenticated;

create function private.is_valid_timezone(tz text) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from pg_catalog.pg_timezone_names where name = tz)
$$;

-- Perfil ----------------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) between 1 and 80),
  timezone text not null default 'America/Sao_Paulo' check (private.is_valid_timezone(timezone)),
  locale text not null default 'pt-BR' check (locale in ('pt-BR')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.profiles is 'Um perfil por usuário, criado automaticamente no cadastro.';

create trigger profiles_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();

alter table public.profiles enable row level security;
create policy "perfil: ler o próprio" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "perfil: editar o próprio" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id);
  insert into public.user_preferences (user_id) values (new.id);
  return new;
end $$;

-- Preferências ----------------------------------------------------------------------------

create table public.user_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  preferences jsonb not null default '{}'::jsonb check (jsonb_typeof(preferences) = 'object'),
  updated_at timestamptz not null default now()
);
comment on table public.user_preferences is 'Preferências do app (validadas por zod em @vyron/core).';

create trigger user_preferences_updated_at before update on public.user_preferences
  for each row execute function private.set_updated_at();

alter table public.user_preferences enable row level security;
create policy "preferências: ler as próprias" on public.user_preferences
  for select to authenticated using (user_id = (select auth.uid()));
create policy "preferências: editar as próprias" on public.user_preferences
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- Consentimentos (LGPD) — somente inclusão; revogar = nova linha com granted = false ---------

create table public.consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('terms', 'privacy', 'health_data', 'ai_access', 'international_transfer')),
  version text not null check (char_length(version) between 1 and 20),
  granted boolean not null,
  created_at timestamptz not null default now()
);
create index consents_user_kind_idx on public.consents (user_id, kind, created_at desc);

alter table public.consents enable row level security;
create policy "consentimentos: ler os próprios" on public.consents
  for select to authenticated using (user_id = (select auth.uid()));
create policy "consentimentos: registrar só pelo app" on public.consents
  for insert to authenticated with check (user_id = (select auth.uid()) and private.is_first_party());

-- Permissões da IA por módulo — só o app altera; padrão: tudo desligado ---------------------

create table public.ai_module_permissions (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  module text not null check (module in (
    'planner', 'routines', 'fitness', 'nutrition', 'medications', 'finance', 'goals', 'memory'
  )),
  can_read boolean not null default false,
  can_write boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, module),
  check (can_read or not can_write)
);

create trigger ai_module_permissions_updated_at before update on public.ai_module_permissions
  for each row execute function private.set_updated_at();

alter table public.ai_module_permissions enable row level security;
create policy "permissões IA: ler as próprias" on public.ai_module_permissions
  for select to authenticated using (user_id = (select auth.uid()));
create policy "permissões IA: criar só pelo app" on public.ai_module_permissions
  for insert to authenticated with check (user_id = (select auth.uid()) and private.is_first_party());
create policy "permissões IA: alterar só pelo app" on public.ai_module_permissions
  for update to authenticated
  using (user_id = (select auth.uid()) and private.is_first_party())
  with check (user_id = (select auth.uid()) and private.is_first_party());
create policy "permissões IA: remover só pelo app" on public.ai_module_permissions
  for delete to authenticated using (user_id = (select auth.uid()) and private.is_first_party());

-- Auditoria — somente inclusão; ator e cliente vêm do token, não do pedido -------------------

create table public.audit_logs (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  actor text not null check (actor in ('user', 'ai', 'system')),
  client_id text,
  action text not null check (char_length(action) between 1 and 80),
  entity text check (char_length(entity) <= 80),
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);
create index audit_logs_user_created_idx on public.audit_logs (user_id, created_at desc);

create function private.audit_set_actor() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.role() = 'authenticated' then
    new.client_id := nullif(auth.jwt() ->> 'client_id', '');
    new.actor := case when new.client_id is null then 'user' else 'ai' end;
  end if;
  return new;
end $$;
create trigger audit_logs_set_actor before insert on public.audit_logs
  for each row execute function private.audit_set_actor();

alter table public.audit_logs enable row level security;
create policy "auditoria: ler a própria" on public.audit_logs
  for select to authenticated using (user_id = (select auth.uid()));
create policy "auditoria: registrar a própria" on public.audit_logs
  for insert to authenticated with check (user_id = (select auth.uid()));

-- Chamadas de ferramentas da IA ------------------------------------------------------------

create table public.ai_tool_calls (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  client_id text,
  tool text not null check (char_length(tool) between 1 and 80),
  input_hash text not null check (char_length(input_hash) = 64),
  status text not null check (status in ('ok', 'error', 'denied', 'pending_confirmation')),
  error text check (char_length(error) <= 500),
  duration_ms integer check (duration_ms >= 0),
  created_at timestamptz not null default now()
);
create index ai_tool_calls_user_created_idx on public.ai_tool_calls (user_id, created_at desc);

create function private.tool_call_set_client() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.role() = 'authenticated' then
    new.client_id := nullif(auth.jwt() ->> 'client_id', '');
  end if;
  return new;
end $$;
create trigger ai_tool_calls_set_client before insert on public.ai_tool_calls
  for each row execute function private.tool_call_set_client();

alter table public.ai_tool_calls enable row level security;
create policy "chamadas IA: ler as próprias" on public.ai_tool_calls
  for select to authenticated using (user_id = (select auth.uid()));
create policy "chamadas IA: registrar as próprias" on public.ai_tool_calls
  for insert to authenticated with check (user_id = (select auth.uid()));

-- Ações pendentes — a IA propõe, só o app confirma -----------------------------------------

create table public.ai_pending_actions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tool text not null check (char_length(tool) between 1 and 80),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  payload_hash text not null check (char_length(payload_hash) = 64),
  summary text not null check (char_length(summary) between 1 and 500),
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'rejected', 'expired', 'executed', 'failed')),
  expires_at timestamptz not null default now() + interval '15 minutes',
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index ai_pending_actions_user_status_idx on public.ai_pending_actions (user_id, status, created_at desc);

-- A IA propõe só o conteúdo; status, prazo e decisão não podem ser escolhidos por quem insere.
revoke insert on public.ai_pending_actions from authenticated;
grant insert (user_id, tool, payload, payload_hash, summary) on public.ai_pending_actions to authenticated;

-- Usuários só podem mudar status (pending → confirmed/rejected) e decided_at; o resto é imutável.
revoke update on public.ai_pending_actions from authenticated;
grant update (status, decided_at) on public.ai_pending_actions to authenticated;

create function private.pending_action_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.role() <> 'authenticated' then
    return new;
  end if;
  if old.status <> 'pending' or new.status not in ('confirmed', 'rejected') then
    raise exception 'Transição de status inválida: % → %', old.status, new.status using errcode = 'check_violation';
  end if;
  if old.expires_at < now() then
    raise exception 'Ação expirada' using errcode = 'check_violation';
  end if;
  new.decided_at := now();
  return new;
end $$;
create trigger ai_pending_actions_guard before update on public.ai_pending_actions
  for each row execute function private.pending_action_guard();

alter table public.ai_pending_actions enable row level security;
create policy "ações pendentes: ler as próprias" on public.ai_pending_actions
  for select to authenticated using (user_id = (select auth.uid()));
create policy "ações pendentes: propor" on public.ai_pending_actions
  for insert to authenticated with check (user_id = (select auth.uid()) and status = 'pending');
create policy "ações pendentes: decidir só pelo app" on public.ai_pending_actions
  for update to authenticated
  using (user_id = (select auth.uid()) and private.is_first_party())
  with check (user_id = (select auth.uid()) and private.is_first_party());

-- Usuários que já existiam antes desta migration ------------------------------------------

insert into public.profiles (id) select id from auth.users on conflict do nothing;
insert into public.user_preferences (user_id) select id from auth.users on conflict do nothing;
