# Testes do banco

`rls_fundacao.sql` — simula sessões do app, do Claude (token com `client_id`), de outro usuário e anônima,
e termina com `raise exception` para desfazer tudo. Rodar no SQL Editor do projeto (ou via MCP).

Resultado esperado (2026-12-01, todos conferidos):

| Verificação | Esperado |
|---|---|
| App vê consentimentos de outro usuário | 0 |
| Auditoria pelo app pedindo ator=system | gravado `user` |
| Fuso horário inválido | recusado |
| IA propõe ação pendente | ok |
| IA tenta se autoconfirmar | 0 linhas alteradas |
| IA altera permissões / registra consentimento | recusado |
| Auditoria pela IA fingindo ser usuária | gravado `ai/<client_id>` |
| IA insere ação já confirmada | recusado |
| App confirma | 1 linha |
| Mudar decisão já tomada | recusado |
| Outro usuário vê ações/auditoria da dona | 0 |
| Anônimo vê perfis | 0 |

Pendente: converter para pgTAP e rodar no CI com `supabase test db`.
