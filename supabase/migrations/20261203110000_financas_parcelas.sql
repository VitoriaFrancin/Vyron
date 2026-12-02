-- Fase 5 — compra parcelada no cartão gravada de uma vez (plano + todas as parcelas, ou nada).
-- O app calcula as faturas de cada parcela com @vyron/core (mesma regra usada em toda parte);
-- aqui só conferimos coerência: parcelas 1..N, soma = total, faturas em meses consecutivos.

create function public.create_card_installments(
  p_card_id uuid,
  p_description text,
  p_total_cents bigint,
  p_purchase_date date,
  p_category_id uuid,
  p_tags text[],
  p_notes text,
  p_rows jsonb -- [{ "n": 1, "cents": 3334, "statement": "2027-02", "date": "2027-01-31" }, ...]
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  plan_id uuid;
  n_rows int := jsonb_array_length(p_rows);
  r record;
  prev_key text;
begin
  if not private.is_first_party() then
    raise exception 'Só pelo app' using errcode = 'insufficient_privilege';
  end if;
  if n_rows < 2 or n_rows > 48 then
    raise exception 'Parcelas: entre 2 e 48' using errcode = 'check_violation';
  end if;
  if (select coalesce(sum((e ->> 'cents')::bigint), -1) from jsonb_array_elements(p_rows) e) <> p_total_cents then
    raise exception 'A soma das parcelas difere do total' using errcode = 'check_violation';
  end if;

  insert into public.installment_plans (card_id, description, total_cents, installments, purchase_date)
  values (p_card_id, p_description, p_total_cents, n_rows, p_purchase_date)
  returning id into plan_id;

  for r in
    select (e ->> 'n')::int as n, (e ->> 'cents')::bigint as cents, e ->> 'statement' as statement, (e ->> 'date')::date as d, ord
    from jsonb_array_elements(p_rows) with ordinality as x(e, ord)
    order by ord
  loop
    if r.n <> r.ord then
      raise exception 'Parcelas fora de ordem' using errcode = 'check_violation';
    end if;
    if prev_key is not null and r.statement <> to_char(to_date(prev_key || '-01', 'YYYY-MM-DD') + interval '1 month', 'YYYY-MM') then
      raise exception 'Faturas das parcelas precisam ser consecutivas' using errcode = 'check_violation';
    end if;
    prev_key := r.statement;
    insert into public.financial_transactions
      (type, amount_cents, description, date, card_id, statement_key, category_id, installment_plan_id, installment_no, tags, notes)
    values
      ('expense', r.cents, format('%s (%s/%s)', p_description, r.n, n_rows), r.d, p_card_id, r.statement, p_category_id, plan_id, r.n,
       coalesce(p_tags, '{}'), p_notes);
  end loop;
  return plan_id;
end $$;
revoke execute on function public.create_card_installments(uuid, text, bigint, date, uuid, text[], text, jsonb) from public, anon;
grant execute on function public.create_card_installments(uuid, text, bigint, date, uuid, text[], text, jsonb) to authenticated;
