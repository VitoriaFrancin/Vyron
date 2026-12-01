-- Fase 5 — Finanças. Valores sempre em centavos (bigint). Nada movimenta dinheiro real.
-- Tipos de lançamento:
--   expense      despesa: de uma conta (account_id) OU no cartão (card_id + statement_key AAAA-MM)
--   income       receita: numa conta
--   transfer     transferência entre contas (account_id → to_account_id)
--   card_payment pagamento de fatura: sai da conta (account_id) e abate a fatura (card_id + statement_key)

create table public.financial_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  kind text not null default 'checking' check (kind in ('checking', 'savings', 'cash', 'other')),
  opening_balance_cents bigint not null default 0 check (abs(opening_balance_cents) <= 10000000000),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.credit_cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  closing_day smallint not null check (closing_day between 1 and 31),
  due_day smallint not null check (due_day between 1 and 31),
  limit_cents bigint check (limit_cents > 0),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.financial_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  parent_id uuid,
  kind text not null check (kind in ('expense', 'income')),
  name text not null check (char_length(btrim(name)) between 1 and 40),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (parent_id, user_id) references public.financial_categories (id, user_id) on delete cascade
);
create unique index financial_categories_name_idx on public.financial_categories (user_id, coalesce(parent_id, '00000000-0000-0000-0000-000000000000'), lower(name)) where archived_at is null;

create function private.categories_one_level() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.parent_id is not null and exists (select 1 from public.financial_categories p where p.id = new.parent_id and (p.parent_id is not null or p.kind <> new.kind)) then
    raise exception 'Subcategoria precisa de uma categoria principal do mesmo tipo' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger financial_categories_one_level before insert or update on public.financial_categories
  for each row execute function private.categories_one_level();

create table public.installment_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  card_id uuid not null,
  description text not null check (char_length(btrim(description)) between 1 and 200),
  total_cents bigint not null check (total_cents > 0 and total_cents <= 10000000000),
  installments smallint not null check (installments between 2 and 48),
  purchase_date date not null,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (card_id, user_id) references public.credit_cards (id, user_id) on delete cascade
);

create table public.recurring_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type text not null check (type in ('expense', 'income')),
  description text not null check (char_length(btrim(description)) between 1 and 200),
  amount_cents bigint not null check (amount_cents > 0 and amount_cents <= 10000000000),
  day_of_month smallint not null check (day_of_month between 1 and 31),
  account_id uuid,
  card_id uuid,
  category_id uuid,
  start_date date not null,
  end_date date,
  generated_until date,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (account_id, user_id) references public.financial_accounts (id, user_id) on delete cascade,
  foreign key (card_id, user_id) references public.credit_cards (id, user_id) on delete cascade,
  foreign key (category_id, user_id) references public.financial_categories (id, user_id) on delete set null (category_id),
  check (num_nonnulls(account_id, card_id) = 1),
  check (type = 'expense' or card_id is null),
  check (end_date is null or end_date >= start_date)
);

create table public.bills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('payable', 'receivable')),
  description text not null check (char_length(btrim(description)) between 1 and 200),
  amount_cents bigint not null check (amount_cents > 0 and amount_cents <= 10000000000),
  due_date date not null,
  category_id uuid,
  account_id uuid,
  paid_at timestamptz,
  paid_transaction_id uuid,
  remind_days_before smallint check (remind_days_before between 0 and 30),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id),
  foreign key (category_id, user_id) references public.financial_categories (id, user_id) on delete set null (category_id),
  foreign key (account_id, user_id) references public.financial_accounts (id, user_id) on delete set null (account_id)
);
create index bills_open_idx on public.bills (user_id, due_date) where paid_at is null and deleted_at is null;

create table public.financial_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type text not null check (type in ('expense', 'income', 'transfer', 'card_payment')),
  amount_cents bigint not null check (amount_cents > 0 and amount_cents <= 10000000000),
  description text not null check (char_length(btrim(description)) between 1 and 200),
  date date not null,
  account_id uuid,
  to_account_id uuid,
  card_id uuid,
  statement_key text check (statement_key ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  category_id uuid,
  installment_plan_id uuid,
  installment_no smallint,
  recurring_rule_id uuid,
  bill_id uuid,
  tags text[] not null default '{}' check (cardinality(tags) <= 10),
  notes text check (char_length(notes) <= 2000),
  import_key text check (char_length(import_key) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id),
  foreign key (account_id, user_id) references public.financial_accounts (id, user_id) on delete cascade,
  foreign key (to_account_id, user_id) references public.financial_accounts (id, user_id) on delete cascade,
  foreign key (card_id, user_id) references public.credit_cards (id, user_id) on delete cascade,
  foreign key (category_id, user_id) references public.financial_categories (id, user_id) on delete set null (category_id),
  foreign key (installment_plan_id, user_id) references public.installment_plans (id, user_id) on delete cascade,
  foreign key (recurring_rule_id, user_id) references public.recurring_rules (id, user_id) on delete set null (recurring_rule_id),
  foreign key (bill_id, user_id) references public.bills (id, user_id) on delete set null (bill_id),
  check (
    (type = 'expense' and num_nonnulls(account_id, card_id) = 1 and to_account_id is null and (card_id is null) = (statement_key is null))
    or (type = 'income' and account_id is not null and card_id is null and to_account_id is null and statement_key is null)
    or (type = 'transfer' and account_id is not null and to_account_id is not null and account_id <> to_account_id and card_id is null and category_id is null)
    or (type = 'card_payment' and account_id is not null and card_id is not null and statement_key is not null and to_account_id is null)
  ),
  check ((installment_plan_id is null) = (installment_no is null))
);
create index financial_transactions_user_date_idx on public.financial_transactions (user_id, date desc) where deleted_at is null;
create index financial_transactions_card_idx on public.financial_transactions (card_id, statement_key) where card_id is not null and deleted_at is null;
create unique index financial_transactions_import_idx on public.financial_transactions (account_id, import_key) where import_key is not null;
create unique index financial_transactions_recurring_idx on public.financial_transactions (recurring_rule_id, date) where recurring_rule_id is not null;
alter table public.bills add constraint bills_paid_tx_fkey foreign key (paid_transaction_id, user_id) references public.financial_transactions (id, user_id) on delete set null (paid_transaction_id);

create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category_id uuid not null,
  month text check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'), -- null = vale para todos os meses
  limit_cents bigint not null check (limit_cents > 0 and limit_cents <= 10000000000),
  created_at timestamptz not null default now(),
  foreign key (category_id, user_id) references public.financial_categories (id, user_id) on delete cascade
);
create unique index budgets_unique_idx on public.budgets (category_id, coalesce(month, '*'));

create table public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  target_cents bigint not null check (target_cents > 0 and target_cents <= 10000000000),
  deadline date,
  monthly_plan_cents bigint check (monthly_plan_cents > 0),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.goal_contributions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id uuid not null,
  amount_cents bigint not null check (amount_cents <> 0 and abs(amount_cents) <= 10000000000), -- negativo = resgate
  date date not null,
  created_at timestamptz not null default now(),
  foreign key (goal_id, user_id) references public.savings_goals (id, user_id) on delete cascade
);

-- updated_at
do $$
declare t text;
begin
  foreach t in array array['financial_accounts', 'credit_cards', 'recurring_rules', 'bills', 'financial_transactions', 'savings_goals'] loop
    execute format('create trigger %1$s_updated_at before update on public.%1$I for each row execute function private.set_updated_at()', t);
  end loop;
end $$;

-- RLS: a própria usuária. A IA (cliente OAuth) só LÊ finanças; escrever é só pelo app (com confirmação na Fase de IA).
do $$
declare t text;
begin
  foreach t in array array['financial_accounts', 'credit_cards', 'financial_categories', 'installment_plans', 'recurring_rules',
                           'bills', 'financial_transactions', 'budgets', 'savings_goals', 'goal_contributions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "%1$s: ler os próprios" on public.%1$I for select to authenticated using (user_id = (select auth.uid()))', t);
    execute format('create policy "%1$s: criar pelo app" on public.%1$I for insert to authenticated with check (user_id = (select auth.uid()) and private.is_first_party())', t);
    execute format('create policy "%1$s: alterar pelo app" on public.%1$I for update to authenticated using (user_id = (select auth.uid()) and private.is_first_party()) with check (user_id = (select auth.uid()) and private.is_first_party())', t);
    execute format('create policy "%1$s: remover pelo app" on public.%1$I for delete to authenticated using (user_id = (select auth.uid()) and private.is_first_party())', t);
  end loop;
end $$;

-- Visões calculadas (respeitam a RLS das tabelas) ------------------------------------------
create view public.account_balances with (security_invoker = true) as
select a.id as account_id, a.user_id, a.name,
  a.opening_balance_cents
  + coalesce((select sum(case
        when t.type = 'income' then t.amount_cents
        when t.type in ('expense', 'card_payment') then -t.amount_cents
        when t.type = 'transfer' and t.account_id = a.id then -t.amount_cents
        when t.type = 'transfer' and t.to_account_id = a.id then t.amount_cents
        else 0 end)
      from public.financial_transactions t
      where t.deleted_at is null and (t.account_id = a.id or t.to_account_id = a.id)), 0) as balance_cents
from public.financial_accounts a
where a.archived_at is null;

create view public.card_statements with (security_invoker = true) as
select t.card_id, t.user_id, t.statement_key,
  sum(case when t.type = 'expense' then t.amount_cents else 0 end) as purchases_cents,
  sum(case when t.type = 'card_payment' then t.amount_cents else 0 end) as paid_cents,
  sum(case when t.type = 'expense' then t.amount_cents else -t.amount_cents end) as open_cents
from public.financial_transactions t
where t.card_id is not null and t.deleted_at is null
group by t.card_id, t.user_id, t.statement_key;

-- Categorias iniciais (chamada pelo app quando a usuária ainda não tem nenhuma).
create function public.seed_financial_categories() returns void
language plpgsql security invoker set search_path = '' as $$
declare uid uuid := auth.uid(); parent uuid; r record;
begin
  if uid is null or not private.is_first_party() then raise exception 'Só pelo app' using errcode = 'insufficient_privilege'; end if;
  if exists (select 1 from public.financial_categories where user_id = uid) then return; end if;
  for r in select * from (values
    ('expense', 'Moradia', array['Aluguel', 'Condomínio', 'Luz', 'Água', 'Internet']),
    ('expense', 'Alimentação', array['Mercado', 'Restaurante', 'Delivery', 'Padaria']),
    ('expense', 'Transporte', array['Combustível', 'Aplicativo', 'Transporte público', 'Manutenção']),
    ('expense', 'Saúde', array['Farmácia', 'Consultas', 'Plano de saúde']),
    ('expense', 'Lazer', array['Streaming', 'Saídas', 'Viagem']),
    ('expense', 'Compras', array['Roupas', 'Casa', 'Eletrônicos']),
    ('expense', 'Educação', array['Cursos', 'Livros']),
    ('expense', 'Cuidados pessoais', array['Academia', 'Beleza']),
    ('expense', 'Outros', array[]::text[]),
    ('income', 'Salário', array[]::text[]),
    ('income', 'Renda extra', array[]::text[]),
    ('income', 'Reembolsos', array[]::text[])
  ) as v(kind, name, children) loop
    insert into public.financial_categories (kind, name) values (r.kind, r.name) returning id into parent;
    insert into public.financial_categories (kind, name, parent_id) select r.kind, c, parent from unnest(r.children) as c;
  end loop;
end $$;
revoke execute on function public.seed_financial_categories() from public, anon;
grant execute on function public.seed_financial_categories() to authenticated;
