-- Contas anuais (IPVA, IPTU, seguro, matrícula…): o Vyron mostra quanto guardar por mês até o vencimento
-- e desconta essa provisão do "Livre". Só o app acessa; a IA (cliente OAuth) não lê finanças daqui.
create table public.annual_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  amount_cents bigint not null check (amount_cents > 0 and amount_cents <= 10000000000),
  due_month smallint not null check (due_month between 1 and 12),
  category_id uuid,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (category_id, user_id) references public.financial_categories (id, user_id) on delete set null (category_id)
);
create trigger annual_expenses_updated_at before update on public.annual_expenses
  for each row execute function private.set_updated_at();

alter table public.annual_expenses enable row level security;
create policy "contas anuais: só pelo app" on public.annual_expenses
  for all to authenticated
  using (user_id = (select auth.uid()) and private.is_first_party())
  with check (user_id = (select auth.uid()) and private.is_first_party());
