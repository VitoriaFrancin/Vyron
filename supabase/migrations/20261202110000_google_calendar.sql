-- Agendas externas: só endereços secretos do Google Calendar (o servidor não busca URLs arbitrárias)
-- e sincronização automática a cada hora.
alter table public.calendar_feeds drop constraint calendar_feeds_ical_url_check;
alter table public.calendar_feeds add constraint calendar_feeds_ical_url_check
  check (ical_url ~ '^https://calendar\.google\.com/calendar/ical/[^[:space:]?#]+\.ics$' and char_length(ical_url) <= 2048);

select cron.schedule(
  'calendar-sync',
  '7 * * * *',
  $cron$
    select net.http_post(
      url := 'https://tglsdglvebfipptwcxcx.supabase.co/functions/v1/calendar-sync',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 60000
    )
  $cron$
);
