-- Assinaturas: recorrências de despesa marcadas como assinatura (Netflix, Spotify, academia…).
alter table public.recurring_rules
  add column subscription boolean not null default false,
  add constraint recurring_rules_subscription_expense check (not subscription or type = 'expense');
