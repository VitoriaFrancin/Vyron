-- Fase 6 — Remédios: cadastro com horários e dose, doses (tomei/pulei), estoque e aviso de recompra.
-- Dado de saúde (LGPD, dado sensível):
--   * só o app lê e escreve; clientes OAuth (IA) não leem nem escrevem — decisão da usuária;
--   * cadastrar exige consentimento 'health_data' vigente.

create function private.has_consent(p_kind text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select c.granted from public.consents c
    where c.user_id = auth.uid() and c.kind = p_kind
    order by c.created_at desc limit 1
  ), false)
$$;
revoke execute on function private.has_consent(text) from public, anon;
grant execute on function private.has_consent(text) to authenticated;

create function private.valid_times(t text[]) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(bool_and(x ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'), false) from unnest(t) x
$$;

create table public.medications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  dose text not null check (char_length(btrim(dose)) between 1 and 80),
  units_per_dose numeric(8, 2) not null default 1 check (units_per_dose > 0 and units_per_dose <= 100),
  times text[] not null check (cardinality(times) between 1 and 12 and private.valid_times(times)),
  weekdays smallint[] check (weekdays is null or (cardinality(weekdays) between 1 and 7 and weekdays <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[])),
  start_date date not null,
  end_date date check (end_date is null or end_date >= start_date),
  stock_units numeric(10, 2) check (stock_units is null or stock_units >= 0),
  refill_days smallint not null default 5 check (refill_days between 1 and 60),
  refill_alerted_on date,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.medication_doses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  medication_id uuid not null,
  scheduled_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'taken', 'skipped')),
  decided_at timestamptz,
  notified_at timestamptz,
  renotified_at timestamptz,
  action_token_hash text check (action_token_hash is null or char_length(action_token_hash) = 64),
  created_at timestamptz not null default now(),
  unique (medication_id, scheduled_at),
  foreign key (medication_id, user_id) references public.medications (id, user_id) on delete cascade
);
create index medication_doses_user_time_idx on public.medication_doses (user_id, scheduled_at desc);
create index medication_doses_renotify_idx on public.medication_doses (notified_at) where status = 'pending' and renotified_at is null;

create trigger medications_updated_at before update on public.medications
  for each row execute function private.set_updated_at();

-- Estoque acompanha as doses: tomar desconta, desfazer devolve. Nunca fica negativo.
create function private.dose_stock() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  units numeric;
  delta numeric := 0;
begin
  select units_per_dose into units from public.medications where id = new.medication_id;
  if tg_op = 'INSERT' then
    if new.status = 'taken' then delta := -units; end if;
    new.decided_at := case when new.status = 'pending' then null else now() end;
  elsif old.status is distinct from new.status then
    if new.status = 'taken' then delta := -units; elsif old.status = 'taken' then delta := units; end if;
    new.decided_at := case when new.status = 'pending' then null else now() end;
  end if;
  if delta <> 0 then
    update public.medications set stock_units = greatest(0, stock_units + delta)
      where id = new.medication_id and stock_units is not null;
  end if;
  return new;
end $$;
create trigger medication_doses_stock before insert or update of status on public.medication_doses
  for each row execute function private.dose_stock();

-- Mudou horário/dias/período: doses futuras ainda não notificadas deixam de valer (o servidor recria).
create function private.medication_reschedule() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.times is distinct from new.times or old.weekdays is distinct from new.weekdays
     or old.start_date is distinct from new.start_date or old.end_date is distinct from new.end_date
     or (new.archived_at is not null and old.archived_at is null) then
    delete from public.medication_doses
      where medication_id = new.id and status = 'pending' and notified_at is null and scheduled_at > now();
  end if;
  -- repôs estoque: libera um novo aviso de recompra
  if new.stock_units is distinct from old.stock_units and coalesce(new.stock_units, 0) > coalesce(old.stock_units, 0) then
    new.refill_alerted_on := null;
  end if;
  return new;
end $$;
create trigger medications_reschedule before update on public.medications
  for each row execute function private.medication_reschedule();

-- RLS: só o app da própria usuária; cadastro e marcações exigem consentimento de saúde.
alter table public.medications enable row level security;
alter table public.medication_doses enable row level security;

create policy "remédios: ler pelo app" on public.medications
  for select to authenticated using (user_id = (select auth.uid()) and private.is_first_party());
create policy "remédios: criar pelo app com consentimento" on public.medications
  for insert to authenticated with check (user_id = (select auth.uid()) and private.is_first_party() and private.has_consent('health_data'));
create policy "remédios: alterar pelo app com consentimento" on public.medications
  for update to authenticated
  using (user_id = (select auth.uid()) and private.is_first_party())
  with check (user_id = (select auth.uid()) and private.is_first_party() and private.has_consent('health_data'));
create policy "remédios: remover pelo app" on public.medications
  for delete to authenticated using (user_id = (select auth.uid()) and private.is_first_party());

create policy "doses: ler pelo app" on public.medication_doses
  for select to authenticated using (user_id = (select auth.uid()) and private.is_first_party());
create policy "doses: registrar pelo app com consentimento" on public.medication_doses
  for insert to authenticated with check (user_id = (select auth.uid()) and private.is_first_party() and private.has_consent('health_data'));
create policy "doses: alterar pelo app com consentimento" on public.medication_doses
  for update to authenticated
  using (user_id = (select auth.uid()) and private.is_first_party())
  with check (user_id = (select auth.uid()) and private.is_first_party() and private.has_consent('health_data'));

-- O app não escolhe estado de notificação nem token de ação.
revoke insert, update on public.medication_doses from authenticated;
grant insert (medication_id, scheduled_at, status) on public.medication_doses to authenticated;
grant update (status) on public.medication_doses to authenticated;
revoke update on public.medications from authenticated;
grant update (name, dose, units_per_dose, times, weekdays, start_date, end_date, stock_units, refill_days, archived_at) on public.medications to authenticated;

-- Marca uma dose (cria a linha se o servidor ainda não criou). Só o status é decidido pelo app.
create function public.mark_dose(p_medication_id uuid, p_scheduled_at timestamptz, p_status text) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if p_status not in ('pending', 'taken', 'skipped') then
    raise exception 'Status inválido' using errcode = 'check_violation';
  end if;
  insert into public.medication_doses (medication_id, scheduled_at, status)
  values (p_medication_id, p_scheduled_at, p_status)
  on conflict (medication_id, scheduled_at) do update set status = excluded.status;
end $$;
revoke execute on function public.mark_dose(uuid, timestamptz, text) from public, anon;
grant execute on function public.mark_dose(uuid, timestamptz, text) to authenticated;

-- Marcação pelo botão da notificação (Edge Function dose-action, sem sessão): confere o token da dose.
create function public.mark_dose_by_token(p_dose_id uuid, p_token_hash text, p_status text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if p_status not in ('taken', 'skipped') then return false; end if;
  update public.medication_doses
    set status = p_status
    where id = p_dose_id and action_token_hash = p_token_hash and status = 'pending'
      and scheduled_at > now() - interval '24 hours';
  get diagnostics n = row_count;
  return n = 1;
end $$;
revoke execute on function public.mark_dose_by_token(uuid, text, text) from public, anon, authenticated;
grant execute on function public.mark_dose_by_token(uuid, text, text) to service_role;
