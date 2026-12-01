-- Chat do Vyron dentro do app: conversas, mensagens e contagem de uso diário por provedor.
-- Só o próprio app (sessão sem client_id) escreve; o conector MCP não acessa o histórico.

create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null default 'Nova conversa' check (char_length(title) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create index ai_conversations_user_idx on public.ai_conversations (user_id, updated_at desc);
create trigger ai_conversations_updated_at before update on public.ai_conversations
  for each row execute function private.set_updated_at();

create table public.ai_messages (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  conversation_id uuid not null,
  role text not null check (role in ('user', 'assistant', 'tool')),
  content text not null default '' check (char_length(content) <= 20000),
  tool_calls jsonb check (tool_calls is null or jsonb_typeof(tool_calls) = 'array'),
  tool_call_id text check (tool_call_id ~ '^[A-Za-z0-9]{9}$'),
  tool_name text check (char_length(tool_name) <= 80),
  provider text check (provider in ('mistral', 'groq')),
  model text check (char_length(model) <= 80),
  created_at timestamptz not null default now(),
  foreign key (conversation_id, user_id) references public.ai_conversations (id, user_id) on delete cascade,
  check ((role = 'tool') = (tool_call_id is not null))
);
create index ai_messages_conversation_idx on public.ai_messages (conversation_id, id);

create table public.ai_usage (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null,
  provider text not null check (provider in ('mistral', 'groq')),
  requests integer not null default 0 check (requests >= 0),
  prompt_tokens bigint not null default 0 check (prompt_tokens >= 0),
  completion_tokens bigint not null default 0 check (completion_tokens >= 0),
  primary key (user_id, day, provider)
);

alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;
alter table public.ai_usage enable row level security;

do $$
declare t text;
begin
  foreach t in array array['ai_conversations', 'ai_messages', 'ai_usage'] loop
    execute format('create policy "%1$s: ler pelo app" on public.%1$I for select to authenticated using (user_id = (select auth.uid()) and private.is_first_party())', t);
    execute format('create policy "%1$s: criar pelo app" on public.%1$I for insert to authenticated with check (user_id = (select auth.uid()) and private.is_first_party())', t);
    execute format('create policy "%1$s: alterar pelo app" on public.%1$I for update to authenticated using (user_id = (select auth.uid()) and private.is_first_party()) with check (user_id = (select auth.uid()) and private.is_first_party())', t);
    execute format('create policy "%1$s: apagar pelo app" on public.%1$I for delete to authenticated using (user_id = (select auth.uid()) and private.is_first_party())', t);
  end loop;
end $$;

-- Mensagens são imutáveis (só inclusão e exclusão da conversa inteira).
drop policy "ai_messages: alterar pelo app" on public.ai_messages;
revoke update on public.ai_messages from authenticated, anon;
