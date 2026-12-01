-- Fase 3 — Hábitos e rotinas, resumo diário e lembretes de hábitos/rotinas.

-- Hábitos ---------------------------------------------------------------------------------
create table public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  kind text not null check (kind in ('boolean', 'quantity')),
  target numeric not null default 1 check (target > 0 and target <= 100000),
  unit text check (char_length(unit) <= 20),
  weekdays smallint[] check (weekdays is null or (cardinality(weekdays) between 1 and 7 and weekdays <@ array[0,1,2,3,4,5,6]::smallint[])),
  reminder_time time,
  sort_order double precision not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  check (kind = 'quantity' or target = 1),
  check (kind = 'boolean' or char_length(coalesce(unit, '')) > 0)
);
create trigger habits_updated_at before update on public.habits for each row execute function private.set_updated_at();

create table public.habit_logs (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  habit_id uuid not null,
  local_date date not null,
  value numeric not null default 1 check (value >= 0 and value <= 1000000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (habit_id, user_id) references public.habits (id, user_id) on delete cascade,
  unique (habit_id, local_date)
);
create index habit_logs_user_date_idx on public.habit_logs (user_id, local_date);
create trigger habit_logs_updated_at before update on public.habit_logs for each row execute function private.set_updated_at();

-- Rotinas ---------------------------------------------------------------------------------
create table public.routines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  weekdays smallint[] not null check (cardinality(weekdays) between 1 and 7 and weekdays <@ array[0,1,2,3,4,5,6]::smallint[]),
  start_time time,
  reminder boolean not null default false,
  sort_order double precision not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  check (not reminder or start_time is not null)
);
create trigger routines_updated_at before update on public.routines for each row execute function private.set_updated_at();

create table public.routine_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  routine_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  sort_order double precision not null default 0,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (routine_id, user_id) references public.routines (id, user_id) on delete cascade
);
create index routine_items_routine_idx on public.routine_items (routine_id, sort_order);

create table public.routine_item_logs (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item_id uuid not null,
  local_date date not null,
  done_at timestamptz not null default now(),
  primary key (item_id, local_date),
  foreign key (item_id, user_id) references public.routine_items (id, user_id) on delete cascade
);
create index routine_item_logs_user_date_idx on public.routine_item_logs (user_id, local_date);

-- Resumo diário do Vyron (um por dia) -----------------------------------------------------
create table public.daily_summaries (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  local_date date not null,
  content text not null check (char_length(content) between 1 and 2000),
  source text not null check (source in ('ai', 'local')),
  provider text check (provider in ('mistral', 'groq')),
  created_at timestamptz not null default now(),
  primary key (user_id, local_date)
);

-- Lembretes também para hábitos e rotinas --------------------------------------------------
alter table public.reminders add column habit_id uuid, add column routine_id uuid;
alter table public.reminders
  add constraint reminders_habit_fkey foreign key (habit_id, user_id) references public.habits (id, user_id) on delete cascade,
  add constraint reminders_routine_fkey foreign key (routine_id, user_id) references public.routines (id, user_id) on delete cascade;
alter table public.reminders drop constraint reminders_check;
alter table public.reminders add constraint reminders_one_target check (num_nonnulls(task_id, event_id, habit_id, routine_id) = 1);
create unique index reminders_pending_habit_idx on public.reminders (habit_id) where sent_at is null and habit_id is not null;
create unique index reminders_pending_routine_idx on public.reminders (routine_id) where sent_at is null and routine_id is not null;

-- RLS -------------------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['habits', 'habit_logs', 'routines', 'routine_items', 'routine_item_logs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "%1$s: ler os próprios" on public.%1$I for select to authenticated using (user_id = (select auth.uid()))', t);
    execute format('create policy "%1$s: criar os próprios" on public.%1$I for insert to authenticated with check (user_id = (select auth.uid()))', t);
    execute format('create policy "%1$s: alterar os próprios" on public.%1$I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('create policy "%1$s: remover os próprios" on public.%1$I for delete to authenticated using (user_id = (select auth.uid()))', t);
  end loop;
end $$;

-- Resumo: só o app (a Edge Function grava com a sessão da usuária).
alter table public.daily_summaries enable row level security;
create policy "resumo: ler pelo app" on public.daily_summaries for select to authenticated using (user_id = (select auth.uid()) and private.is_first_party());
create policy "resumo: criar pelo app" on public.daily_summaries for insert to authenticated with check (user_id = (select auth.uid()) and private.is_first_party());
