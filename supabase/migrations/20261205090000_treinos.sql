-- Fase 7 — Treinos: biblioteca de exercícios, fichas (A/B/C) com dias e lembrete, sessões e séries.
-- Só o app lê e escreve (clientes OAuth/IA não acessam), como os demais dados de saúde.

create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users (id) on delete cascade, -- null = biblioteca do Vyron
  name text not null check (char_length(btrim(name)) between 1 and 60),
  muscle_group text not null check (muscle_group in ('Peito', 'Costas', 'Ombros', 'Bíceps', 'Tríceps', 'Pernas', 'Posterior', 'Glúteos', 'Panturrilha', 'Abdômen', 'Cardio', 'Outros')),
  kind text not null check (kind in ('strength', 'cardio')),
  archived_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index exercises_name_idx on public.exercises (coalesce(user_id, '00000000-0000-0000-0000-000000000000'), lower(name)) where archived_at is null;

create table public.workout_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  weekdays smallint[] check (weekdays is null or weekdays <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]),
  reminder_time time,
  sort_order integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.workout_template_exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  template_id uuid not null,
  exercise_id uuid not null references public.exercises (id) on delete cascade,
  position smallint not null check (position between 0 and 100),
  target_sets smallint check (target_sets between 1 and 20),
  target_reps text check (char_length(target_reps) <= 10), -- "10" ou "8-12"
  target_minutes smallint check (target_minutes between 1 and 600),
  target_km numeric(6, 2) check (target_km > 0 and target_km <= 500),
  foreign key (template_id, user_id) references public.workout_templates (id, user_id) on delete cascade
);
create index workout_template_exercises_tpl_idx on public.workout_template_exercises (template_id, position);

create table public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  template_id uuid,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  local_date date not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (template_id, user_id) references public.workout_templates (id, user_id) on delete set null (template_id)
);
create index workout_sessions_user_date_idx on public.workout_sessions (user_id, local_date desc);

create table public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  session_id uuid not null,
  exercise_id uuid not null references public.exercises (id) on delete cascade,
  slot smallint not null check (slot between 0 and 100), -- ordem do exercício no treino
  set_no smallint not null check (set_no between 1 and 50),
  reps smallint check (reps between 0 and 1000),
  weight_kg numeric(6, 2) check (weight_kg between 0 and 1000),
  duration_s integer check (duration_s between 0 and 86400),
  distance_m integer check (distance_m between 0 and 1000000),
  done boolean not null default false,
  created_at timestamptz not null default now(),
  unique (session_id, slot, set_no),
  foreign key (session_id, user_id) references public.workout_sessions (id, user_id) on delete cascade
);
create index workout_sets_user_exercise_idx on public.workout_sets (user_id, exercise_id);

create table public.workout_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  weekly_goal smallint not null default 3 check (weekly_goal between 1 and 14)
);

create trigger workout_templates_updated_at before update on public.workout_templates
  for each row execute function private.set_updated_at();

-- RLS ------------------------------------------------------------------------------------------
alter table public.exercises enable row level security;
create policy "exercícios: ler biblioteca e os próprios" on public.exercises
  for select to authenticated using ((user_id is null or user_id = (select auth.uid())) and private.is_first_party());
create policy "exercícios: criar os próprios" on public.exercises
  for insert to authenticated with check (user_id = (select auth.uid()) and private.is_first_party());
create policy "exercícios: alterar os próprios" on public.exercises
  for update to authenticated using (user_id = (select auth.uid()) and private.is_first_party()) with check (user_id = (select auth.uid()));

do $$
declare t text;
begin
  foreach t in array array['workout_templates', 'workout_template_exercises', 'workout_sessions', 'workout_sets', 'workout_settings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "%1$s: só pelo app" on public.%1$I for all to authenticated using (user_id = (select auth.uid()) and private.is_first_party()) with check (user_id = (select auth.uid()) and private.is_first_party())', t);
  end loop;
end $$;

-- Lembrete de treino (mesma fila dos lembretes; o despachante reagenda para o próximo dia programado).
alter table public.reminders add column workout_id uuid;
alter table public.reminders add constraint reminders_workout_fkey foreign key (workout_id, user_id) references public.workout_templates (id, user_id) on delete cascade;
alter table public.reminders drop constraint reminders_one_target;
alter table public.reminders add constraint reminders_one_target check (num_nonnulls(task_id, event_id, habit_id, routine_id, workout_id) = 1);
create unique index reminders_pending_workout_idx on public.reminders (workout_id) where sent_at is null and workout_id is not null;

-- Biblioteca inicial ------------------------------------------------------------------------------
insert into public.exercises (user_id, name, muscle_group, kind)
select null, n, g, k from (values
  ('Supino reto com barra', 'Peito', 'strength'), ('Supino inclinado com halteres', 'Peito', 'strength'), ('Supino reto com halteres', 'Peito', 'strength'),
  ('Crucifixo com halteres', 'Peito', 'strength'), ('Crossover na polia', 'Peito', 'strength'), ('Flexão de braço', 'Peito', 'strength'), ('Peck deck', 'Peito', 'strength'),
  ('Puxada frontal', 'Costas', 'strength'), ('Remada curvada com barra', 'Costas', 'strength'), ('Remada baixa na polia', 'Costas', 'strength'),
  ('Remada unilateral com halter', 'Costas', 'strength'), ('Barra fixa', 'Costas', 'strength'), ('Pulldown com corda', 'Costas', 'strength'),
  ('Desenvolvimento com halteres', 'Ombros', 'strength'), ('Desenvolvimento militar com barra', 'Ombros', 'strength'), ('Elevação lateral', 'Ombros', 'strength'),
  ('Elevação frontal', 'Ombros', 'strength'), ('Crucifixo inverso', 'Ombros', 'strength'), ('Face pull', 'Ombros', 'strength'),
  ('Rosca direta com barra', 'Bíceps', 'strength'), ('Rosca alternada com halteres', 'Bíceps', 'strength'), ('Rosca martelo', 'Bíceps', 'strength'), ('Rosca Scott', 'Bíceps', 'strength'),
  ('Tríceps na polia (corda)', 'Tríceps', 'strength'), ('Tríceps testa', 'Tríceps', 'strength'), ('Tríceps francês', 'Tríceps', 'strength'), ('Mergulho no banco', 'Tríceps', 'strength'),
  ('Agachamento livre', 'Pernas', 'strength'), ('Leg press 45°', 'Pernas', 'strength'), ('Cadeira extensora', 'Pernas', 'strength'), ('Afundo com halteres', 'Pernas', 'strength'),
  ('Agachamento búlgaro', 'Pernas', 'strength'), ('Hack machine', 'Pernas', 'strength'), ('Agachamento sumô', 'Pernas', 'strength'),
  ('Levantamento terra', 'Posterior', 'strength'), ('Stiff', 'Posterior', 'strength'), ('Mesa flexora', 'Posterior', 'strength'), ('Cadeira flexora', 'Posterior', 'strength'),
  ('Elevação pélvica', 'Glúteos', 'strength'), ('Glúteo na polia (coice)', 'Glúteos', 'strength'), ('Cadeira abdutora', 'Glúteos', 'strength'), ('Ponte de glúteo', 'Glúteos', 'strength'),
  ('Panturrilha em pé', 'Panturrilha', 'strength'), ('Panturrilha sentada', 'Panturrilha', 'strength'),
  ('Abdominal supra', 'Abdômen', 'strength'), ('Prancha (segundos em reps)', 'Abdômen', 'strength'), ('Abdominal infra', 'Abdômen', 'strength'), ('Abdominal na polia', 'Abdômen', 'strength'),
  ('Corrida', 'Cardio', 'cardio'), ('Esteira', 'Cardio', 'cardio'), ('Caminhada', 'Cardio', 'cardio'), ('Bicicleta', 'Cardio', 'cardio'),
  ('Bicicleta ergométrica', 'Cardio', 'cardio'), ('Elíptico', 'Cardio', 'cardio'), ('Escada', 'Cardio', 'cardio'), ('Natação', 'Cardio', 'cardio'), ('Remo ergômetro', 'Cardio', 'cardio')
) as v(n, g, k);
