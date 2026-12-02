-- Consentimento: com dois registros no mesmo instante, a revogação vence (mais seguro).
create or replace function private.has_consent(p_kind text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select c.granted from public.consents c
    where c.user_id = auth.uid() and c.kind = p_kind
    order by c.created_at desc, c.granted asc limit 1
  ), false)
$$;
