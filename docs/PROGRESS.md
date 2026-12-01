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
| `packages/core` importado em Edge Function (Deno) | — (projeto Supabase `vyron` criado em sa-east-1, plano gratuito) |
| Conector MCP no app Claude (Android) com OAuth | — (plano Claude: Pro) |
| Push de confirmação no Android | — |
| APK automático | 🟡 workflow `android-apk.yml` criado; aguardando primeira execução |

## Problemas e observações
- Bundle web da tela inicial ~544 KB: o `zod` completo entra no bundle do app. Avaliar `zod/mini` no app na Fase 1.
- `expo-doctor`: 2 verificações não rodaram (sem acesso a exp.host no ambiente de desenvolvimento), não são falhas do projeto.
- Lint (ESLint) ainda não configurado no CI — Fase 1.
- Ícones e splash ainda são os do template do Expo — trocar pela identidade do Vyron na Fase 1.

## Próxima etapa
Testar o APK no Android e criar o projeto Supabase para os spikes de MCP, Deno e push.
