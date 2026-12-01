-- Lembretes: antecedência (minutos) e agendamento a cada minuto via pg_cron.
-- A Edge Function reminders-dispatch é chamada com um segredo que nasce e fica no Vault;
-- ela confere o segredo por public.verify_cron_secret (só a service_role executa).

alter table public.reminders
  add column offset_minutes integer not null default 0 check (offset_minutes between 0 and 10080);

-- No máximo um lembrete pendente por tarefa/evento (o app substitui ao editar).
create unique index reminders_pending_task_idx on public.reminders (task_id) where sent_at is null and task_id is not null;
create unique index reminders_pending_event_idx on public.reminders (event_id) where sent_at is null and event_id is not null;

create extension if not exists pg_cron;

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'cron_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'cron_secret',
      'Autentica as chamadas do pg_cron às Edge Functions');
  end if;
end $$;

create function public.verify_cron_secret(token text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'cron_secret' and decrypted_secret = token)
$$;
revoke execute on function public.verify_cron_secret(text) from public, anon, authenticated;
grant execute on function public.verify_cron_secret(text) to service_role;

select cron.schedule(
  'reminders-dispatch',
  '* * * * *',
  $cron$
    select net.http_post(
      url := 'https://tglsdglvebfipptwcxcx.supabase.co/functions/v1/reminders-dispatch',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 20000
    )
  $cron$
);
