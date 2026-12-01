-- Aparelhos que recebem notificações do servidor (FCM no Android; Web Push no futuro).
-- Só o próprio app registra ou remove aparelhos; um cliente OAuth (Claude) não.

create table public.push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  platform text not null check (platform in ('android', 'web')),
  token text not null check (char_length(token) between 20 and 4096),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  unique (user_id, token)
);
create index push_tokens_user_idx on public.push_tokens (user_id);

alter table public.push_tokens enable row level security;
create policy "aparelhos: ler os próprios" on public.push_tokens
  for select to authenticated using (user_id = (select auth.uid()));
create policy "aparelhos: registrar só pelo app" on public.push_tokens
  for insert to authenticated with check (user_id = (select auth.uid()) and private.is_first_party());
create policy "aparelhos: atualizar só pelo app" on public.push_tokens
  for update to authenticated
  using (user_id = (select auth.uid()) and private.is_first_party())
  with check (user_id = (select auth.uid()) and private.is_first_party());
create policy "aparelhos: remover os próprios" on public.push_tokens
  for delete to authenticated using (user_id = (select auth.uid()));
