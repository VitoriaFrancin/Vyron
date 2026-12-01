# Progresso do projeto

## Fase 1 (original) — Arquitetura e planejamento — ✅ concluída
- Proposta técnica aprovada (`docs/PROPOSTA_TECNICA.md`, seções 0–17).
- Decisões: uso pessoal; Android + web; sem offline; Google Calendar por iCal; voz no final; IA via conector MCP (assinatura Claude); finanças manual + OFX/CSV; IA a partir da Fase 2.
- Repositórios de referência analisados: MayconMeneses/Jarvis (sem licença — só ideias), maddog42000/jarvis (MIT — trechos Android reaproveitáveis com atribuição).

## Fase 0 — Spikes — 🔄 em andamento
| Spike | Status |
|---|---|
| Monorepo + `packages/core` com testes | ✅ pnpm workspaces; regras de dinheiro (centavos, parse pt-BR, parcelas) com 22 testes |
| Expo rodando em Android e Web | 🟡 Web: export estático OK, renderizado no navegador sem erros. Android: falta build/teste em aparelho |
| `packages/core` importado em Edge Function (Deno) | ✅ código idêntico roda no Deno (HTTP 200, mesmos resultados). Exige imports com extensão `.ts`. Cópia via `pnpm sync:core` para `supabase/functions/_shared/core`, verificada no CI |
| Conector MCP no app Claude (Android) com OAuth | 🟡 Servidor `vyron-mcp` publicado (metadados RFC 9728 OK, 401 com `WWW-Authenticate` OK, 2 ferramentas de teste). Página `/oauth/consent` pronta. **Falta:** ligar o OAuth Server no painel do Supabase, ativar GitHub Pages e testar no app Claude (plano Pro) |
| Push de confirmação no Android | — |
| APK automático | 🟡 workflow `android-apk.yml` criado; aguardando primeira execução |

## Problemas e observações
- GitHub Pages diferencia maiúsculas: o repositório é `Vyron`, então o site é `https://vitoriafrancin.github.io/Vyron/` (baseUrl `/Vyron`). O Site URL do Supabase precisa usar o mesmo caminho.
- O ambiente de desenvolvimento na nuvem não acessa `*.supabase.co` diretamente; testes de funções feitos via `pg_net` de dentro do banco.
- Projeto Supabase: `vyron` (ref `tglsdglvebfipptwcxcx`, sa-east-1, plano gratuito). Migrar para Pro antes de dados reais.
- Bundle web da tela inicial ~544 KB: o `zod` completo entra no bundle do app. Avaliar `zod/mini` no app na Fase 1.
- `expo-doctor`: 2 verificações não rodaram (sem acesso a exp.host no ambiente de desenvolvimento), não são falhas do projeto.
- Lint (ESLint) ainda não configurado no CI — Fase 1.
- Ícones e splash ainda são os do template do Expo — trocar pela identidade do Vyron na Fase 1.

## Próxima etapa
Testar o APK no Android e criar o projeto Supabase para os spikes de MCP, Deno e push.
