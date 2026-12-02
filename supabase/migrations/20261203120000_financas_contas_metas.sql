-- Fase 5 — pagar conta, aportar em meta e rotina diária de finanças (recorrências + avisos de vencimento).
-- Tudo é registro: nada movimenta dinheiro de verdade.

-- Marca uma conta a pagar/receber como quitada e cria o lançamento correspondente, numa transação só.
create function public.pay_bill(p_bill_id uuid, p_account_id uuid, p_date date, p_amount_cents bigint) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  b public.bills;
  tx_id uuid;
begin
  if not private.is_first_party() then
    raise exception 'Só pelo app' using errcode = 'insufficient_privilege';
  end if;
  select * into b from public.bills where id = p_bill_id and deleted_at is null for update;
  if not found then
    raise exception 'Conta não encontrada' using errcode = 'no_data_found';
  end if;
  if b.paid_at is not null then
    raise exception 'Conta já quitada' using errcode = 'check_violation';
  end if;
  insert into public.financial_transactions (type, amount_cents, description, date, account_id, category_id, bill_id)
  values (case when b.kind = 'payable' then 'expense' else 'income' end, p_amount_cents, b.description, p_date, p_account_id, b.category_id, b.id)
  returning id into tx_id;
  update public.bills set paid_at = now(), paid_transaction_id = tx_id, account_id = p_account_id where id = b.id;
  return tx_id;
end $$;
revoke execute on function public.pay_bill(uuid, uuid, date, bigint) from public, anon;
grant execute on function public.pay_bill(uuid, uuid, date, bigint) to authenticated;

-- Desfaz a quitação (apaga o lançamento criado por pay_bill).
create function public.unpay_bill(p_bill_id uuid) returns void
language plpgsql security invoker set search_path = '' as $$
declare b public.bills;
begin
  if not private.is_first_party() then
    raise exception 'Só pelo app' using errcode = 'insufficient_privilege';
  end if;
  select * into b from public.bills where id = p_bill_id for update;
  if not found or b.paid_at is null then
    raise exception 'Conta não está quitada' using errcode = 'check_violation';
  end if;
  update public.financial_transactions set deleted_at = now() where id = b.paid_transaction_id;
  update public.bills set paid_at = null, paid_transaction_id = null where id = b.id;
end $$;
revoke execute on function public.unpay_bill(uuid) from public, anon;
grant execute on function public.unpay_bill(uuid) to authenticated;

-- Aporte (positivo) ou resgate (negativo) numa meta; opcionalmente registra a transferência entre contas.
alter table public.goal_contributions add column transaction_id uuid;
alter table public.goal_contributions add constraint goal_contributions_tx_fkey
  foreign key (transaction_id, user_id) references public.financial_transactions (id, user_id) on delete set null (transaction_id);

create function public.add_goal_contribution(p_goal_id uuid, p_amount_cents bigint, p_date date, p_from_account uuid, p_to_account uuid) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  g public.savings_goals;
  tx_id uuid;
  c_id uuid;
begin
  if not private.is_first_party() then
    raise exception 'Só pelo app' using errcode = 'insufficient_privilege';
  end if;
  select * into g from public.savings_goals where id = p_goal_id;
  if not found then
    raise exception 'Meta não encontrada' using errcode = 'no_data_found';
  end if;
  if (p_from_account is null) <> (p_to_account is null) then
    raise exception 'Informe as duas contas da transferência, ou nenhuma' using errcode = 'check_violation';
  end if;
  if p_from_account is not null then
    insert into public.financial_transactions (type, amount_cents, description, date, account_id, to_account_id)
    values ('transfer', abs(p_amount_cents), format('%s: %s', case when p_amount_cents > 0 then 'Meta' else 'Resgate' end, g.name), p_date,
            case when p_amount_cents > 0 then p_from_account else p_to_account end,
            case when p_amount_cents > 0 then p_to_account else p_from_account end)
    returning id into tx_id;
  end if;
  insert into public.goal_contributions (goal_id, amount_cents, date, transaction_id) values (g.id, p_amount_cents, p_date, tx_id)
  returning id into c_id;
  return c_id;
end $$;
revoke execute on function public.add_goal_contribution(uuid, bigint, date, uuid, uuid) from public, anon;
grant execute on function public.add_goal_contribution(uuid, bigint, date, uuid, uuid) to authenticated;

-- Rotina de finanças: de hora em hora gera recorrências vencidas; às 9h locais avisa vencimentos.
select cron.schedule(
  'finance-daily',
  '17 * * * *',
  $cron$
    select net.http_post(
      url := 'https://tglsdglvebfipptwcxcx.supabase.co/functions/v1/finance-daily',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 30000
    )
  $cron$
);
