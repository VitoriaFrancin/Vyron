-- Fase 2 — Planner: projetos, tarefas (com subtarefas), histórico de status, eventos com recorrência
-- (RRULE, RFC 5545), exceções de ocorrência, lembretes e assinatura de agenda externa (iCal).
-- Toda linha pertence a um usuário; RLS em tudo. Soft delete (deleted_at) onde há histórico.

-- Projetos --------------------------------------------------------------------------------

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  color text not null default 'petrol' check (color in ('petrol', 'cyan', 'green', 'amber', 'red', 'violet', 'gray')),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create trigger projects_updated_at before update on public.projects
  for each row execute function private.set_updated_at();

-- Tarefas ---------------------------------------------------------------------------------

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid,
  parent_task_id uuid,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  notes text check (char_length(notes) <= 5000),
  status text not null default 'todo' check (status in ('todo', 'doing', 'done', 'canceled')),
  priority smallint not null default 0 check (priority between 0 and 3), -- 0 nenhuma, 1 baixa, 2 média, 3 alta
  due_date date,
  due_time time,
  completed_at timestamptz,
  sort_order double precision not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id),
  -- projeto e tarefa-mãe precisam ser da mesma usuária
  foreign key (project_id, user_id) references public.projects (id, user_id) on delete set null (project_id),
  foreign key (parent_task_id, user_id) references public.tasks (id, user_id) on delete cascade,
  check (parent_task_id is null or parent_task_id <> id),
  check (due_time is null or due_date is not null),
  check ((status = 'done') = (completed_at is not null))
);
create index tasks_user_open_idx on public.tasks (user_id, due_date) where deleted_at is null and status in ('todo', 'doing');
create index tasks_parent_idx on public.tasks (parent_task_id) where parent_task_id is not null;
create index tasks_project_idx on public.tasks (project_id) where project_id is not null;

-- Subtarefas têm um nível só; status 'done' preenche completed_at.
create function private.tasks_rules() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.parent_task_id is not null then
    if exists (select 1 from public.tasks p where p.id = new.parent_task_id and p.parent_task_id is not null) then
      raise exception 'Subtarefa não pode ter subtarefas' using errcode = 'check_violation';
    end if;
    if exists (select 1 from public.tasks c where c.parent_task_id = new.id) then
      raise exception 'Tarefa com subtarefas não pode virar subtarefa' using errcode = 'check_violation';
    end if;
  end if;
  if new.status = 'done' and (tg_op = 'INSERT' or old.status <> 'done') then
    new.completed_at := coalesce(new.completed_at, now());
  elsif new.status <> 'done' then
    new.completed_at := null;
  end if;
  return new;
end $$;
create trigger tasks_rules before insert or update on public.tasks
  for each row execute function private.tasks_rules();
create trigger tasks_updated_at before update on public.tasks
  for each row execute function private.set_updated_at();

-- Histórico de status (gravado pelo banco; ator vem do token) --------------------------------

create table public.task_status_history (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  task_id uuid not null references public.tasks (id) on delete cascade,
  from_status text,
  to_status text not null,
  actor text not null check (actor in ('user', 'ai', 'system')),
  changed_at timestamptz not null default now()
);
create index task_status_history_task_idx on public.task_status_history (task_id, changed_at);

create function private.tasks_log_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or old.status is distinct from new.status then
    insert into public.task_status_history (user_id, task_id, from_status, to_status, actor)
    values (
      new.user_id, new.id,
      case when tg_op = 'UPDATE' then old.status end,
      new.status,
      case
        when auth.role() <> 'authenticated' then 'system'
        when coalesce(auth.jwt() ->> 'client_id', '') = '' then 'user'
        else 'ai'
      end
    );
  end if;
  return null;
end $$;
create trigger tasks_log_status after insert or update of status on public.tasks
  for each row execute function private.tasks_log_status();

-- Agendas externas (iCal secreto do Google Calendar) — URL é segredo: só o app lê -----------

create table public.calendar_feeds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  ical_url text not null check (ical_url ~ '^https://' and char_length(ical_url) <= 2048),
  last_synced_at timestamptz,
  last_error text check (char_length(last_error) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create trigger calendar_feeds_updated_at before update on public.calendar_feeds
  for each row execute function private.set_updated_at();

-- Eventos ---------------------------------------------------------------------------------

create table public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  feed_id uuid,
  external_uid text check (char_length(external_uid) <= 512),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  notes text check (char_length(notes) <= 5000),
  location text check (char_length(location) <= 300),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  all_day boolean not null default false,
  timezone text not null default 'America/Sao_Paulo' check (private.is_valid_timezone(timezone)),
  rrule text check (rrule ~ '^FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)(;[A-Z]+=[A-Z0-9,+-]+)*$' and char_length(rrule) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id),
  foreign key (feed_id, user_id) references public.calendar_feeds (id, user_id) on delete cascade,
  check (ends_at >= starts_at),
  check ((feed_id is null) = (external_uid is null))
);
create unique index calendar_events_external_idx on public.calendar_events (feed_id, external_uid) where feed_id is not null;
create index calendar_events_user_range_idx on public.calendar_events (user_id, starts_at) where deleted_at is null;
create trigger calendar_events_updated_at before update on public.calendar_events
  for each row execute function private.set_updated_at();

-- Exceções de ocorrências de eventos recorrentes (cancelar ou mover uma ocorrência) ----------

create table public.event_exceptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  event_id uuid not null,
  original_start timestamptz not null,
  canceled boolean not null default false,
  new_starts_at timestamptz,
  new_ends_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (event_id, user_id) references public.calendar_events (id, user_id) on delete cascade,
  unique (event_id, original_start),
  check (canceled or (new_starts_at is not null and new_ends_at is not null and new_ends_at >= new_starts_at))
);

-- Lembretes -------------------------------------------------------------------------------

create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  task_id uuid,
  event_id uuid,
  remind_at timestamptz not null,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (task_id, user_id) references public.tasks (id, user_id) on delete cascade,
  foreign key (event_id, user_id) references public.calendar_events (id, user_id) on delete cascade,
  check (num_nonnulls(task_id, event_id) = 1)
);
create index reminders_due_idx on public.reminders (remind_at) where sent_at is null;

-- RLS -------------------------------------------------------------------------------------

alter table public.projects enable row level security;
alter table public.tasks enable row level security;
alter table public.task_status_history enable row level security;
alter table public.calendar_feeds enable row level security;
alter table public.calendar_events enable row level security;
alter table public.event_exceptions enable row level security;
alter table public.reminders enable row level security;

-- Dados do planner: a própria usuária (app ou IA autorizada) lê e escreve.
-- A checagem de permissão por módulo da IA é feita no servidor MCP antes de cada ferramenta.
do $$
declare t text;
begin
  foreach t in array array['projects', 'tasks', 'calendar_events', 'event_exceptions', 'reminders'] loop
    execute format('create policy "%1$s: ler os próprios" on public.%1$I for select to authenticated using (user_id = (select auth.uid()))', t);
    execute format('create policy "%1$s: criar os próprios" on public.%1$I for insert to authenticated with check (user_id = (select auth.uid()))', t);
    execute format('create policy "%1$s: alterar os próprios" on public.%1$I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('create policy "%1$s: remover os próprios" on public.%1$I for delete to authenticated using (user_id = (select auth.uid()))', t);
  end loop;
end $$;

-- Histórico: só leitura (quem grava é o gatilho).
create policy "histórico de tarefas: ler o próprio" on public.task_status_history
  for select to authenticated using (user_id = (select auth.uid()));

-- Agendas externas: a URL secreta é só do app; a IA não lê nem altera.
create policy "agendas externas: ler pelo app" on public.calendar_feeds
  for select to authenticated using (user_id = (select auth.uid()) and private.is_first_party());
create policy "agendas externas: criar pelo app" on public.calendar_feeds
  for insert to authenticated with check (user_id = (select auth.uid()) and private.is_first_party());
create policy "agendas externas: alterar pelo app" on public.calendar_feeds
  for update to authenticated
  using (user_id = (select auth.uid()) and private.is_first_party())
  with check (user_id = (select auth.uid()) and private.is_first_party());
create policy "agendas externas: remover pelo app" on public.calendar_feeds
  for delete to authenticated using (user_id = (select auth.uid()) and private.is_first_party());

-- Eventos importados de agenda externa são só leitura para a usuária (a sincronização os mantém).
create function private.events_protect_external() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.role() = 'authenticated' and (tg_op = 'INSERT' and new.feed_id is not null or tg_op = 'UPDATE' and old.feed_id is not null) then
    raise exception 'Eventos importados do Google Calendar são somente leitura' using errcode = 'insufficient_privilege';
  end if;
  return new;
end $$;
create trigger calendar_events_protect_external before insert or update on public.calendar_events
  for each row execute function private.events_protect_external();
