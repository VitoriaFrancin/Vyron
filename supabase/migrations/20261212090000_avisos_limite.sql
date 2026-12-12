-- Avisos de limite por categoria já enviados (para avisar no máximo uma vez a 85% e uma ao passar de 100% no mês).
-- Só o servidor (service_role) lê e grava: RLS ligada e sem políticas para o app ou a IA.
create table public.budget_alerts_sent (
  user_id uuid not null references auth.users (id) on delete cascade,
  key text not null check (char_length(key) <= 120), -- "AAAA-MM:categoria:85" ou ":100"
  sent_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.budget_alerts_sent enable row level security;
