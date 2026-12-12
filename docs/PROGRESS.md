# Progresso do projeto

## Fase 1 (original) — Arquitetura e planejamento — ✅ concluída
- Proposta técnica aprovada (`docs/PROPOSTA_TECNICA.md`, seções 0–17).
- Decisões: uso pessoal; Android + web; sem offline; Google Calendar por iCal; voz no final; IA via conector MCP (assinatura Claude); finanças manual + OFX/CSV; IA a partir da Fase 2.
- Repositórios de referência analisados: MayconMeneses/Jarvis (sem licença — só ideias), maddog42000/jarvis (MIT — trechos Android reaproveitáveis com atribuição).

## Fase 0 — Spikes — ✅ concluída (2026-12-01)
| Spike | Status |
|---|---|
| Monorepo + `packages/core` com testes | ✅ pnpm workspaces; regras de dinheiro (centavos, parse pt-BR, parcelas) com 22 testes |
| Expo rodando em Android e Web | ✅ Web OK. Android: APK instalado e aberto no aparelho da usuária em 2026-12-01; formatação de moeda pt-BR (Intl no Hermes) correta |
| `packages/core` importado em Edge Function (Deno) | ✅ código idêntico roda no Deno (HTTP 200, mesmos resultados). Exige imports com extensão `.ts`. Cópia via `pnpm sync:core` para `supabase/functions/_shared/core`, verificada no CI |
| Conector MCP no app Claude com OAuth | ✅ 2026-12-01: conta criada, OAuth autorizado, ferramentas chamadas pelo Claude com o token do usuário (`vyron_whoami` retornou a conta; `finance_simulate_installments` calculou com @vyron/core e rejeitou formato inválido). Confirmado também no app Claude para Android (2026-12-01) |
| Push de confirmação no Android | ✅ Notificação de teste recebida no aparelho (2026-12-01). tabela `push_tokens` (RLS, só o app registra), registro do aparelho no Perfil, função `push-test` enviando direto pelo FCM HTTP v1 (sem serviço intermediário). Segredos: `GOOGLE_SERVICES_JSON` (GitHub), `FCM_SERVICE_ACCOUNT` (Supabase) |
| APK automático | ✅ compilação OK (40 MB, ~27 min) e instalado no aparelho |

## Problemas e observações
- GitHub Pages diferencia maiúsculas: o repositório é `Vyron`, então o site é `https://vitoriafrancin.github.io/Vyron/` (baseUrl `/Vyron`). O Site URL do Supabase precisa usar o mesmo caminho.
- O ambiente de desenvolvimento na nuvem não acessa `*.supabase.co` diretamente; testes de funções feitos via `pg_net` de dentro do banco.
- Projeto Supabase: `vyron` (ref `tglsdglvebfipptwcxcx`, sa-east-1, plano gratuito). Migrar para Pro antes de dados reais.
- Bundle web da tela inicial ~544 KB: o `zod` completo entra no bundle do app. Avaliar `zod/mini` no app na Fase 1.
- `expo-doctor`: 2 verificações não rodaram (sem acesso a exp.host no ambiente de desenvolvimento), não são falhas do projeto.
- Lint (ESLint) ainda não configurado no CI — Fase 1.
- Ícones e splash ainda são os do template do Expo — trocar pela identidade do Vyron na Fase 1.

## Fase 1 — Fundação — ✅ concluída (2026-12-01)
| Item | Status |
|---|---|
| Banco: profiles, user_preferences, consents, ai_module_permissions, audit_logs, ai_tool_calls, ai_pending_actions | ✅ migration `20261201200000_fundacao.sql` aplicada; RLS em todas |
| IA não pode autoconfirmar ações, mudar permissões nem consentimentos (claim `client_id`) | ✅ testado (`supabase/tests/rls_fundacao.sql`) |
| Auditoria grava ator a partir do token (não do pedido) | ✅ testado |
| Advisor de segurança | ✅ só aviso de proteção contra senha vazada (recurso do plano Pro) |
| Testes de RLS em pgTAP no CI | ✅ `supabase/tests/database/rls_fundacao.test.sql` (17 testes), job **Banco** no CI |
| Sessão criptografada no Android | ✅ expo-secure-store (Keystore) em pedaços de 1,8 KB; migração automática da sessão antiga |
| App: login, sessão, navegação (shell), design system base | ✅ login (só entrar), sessão persistida, rotas protegidas, 5 abas (laterais em telas ≥1024 px), perfil com nome editável validado por @vyron/core, sair; componentes Button, Card, EmptyState, Screen, TextField. Sessão no Android em AsyncStorage — avaliar armazenamento criptografado |
| Estética (decisão 2026-12-01): preto + azul petróleo, ciano só para a IA, Sora + Instrument Serif itálico, pílulas, números com centavos apagados, núcleo luminoso do Vyron | ✅ aprovado e aplicado em todas as telas; barra de abas flutuante no celular, menu lateral no desktop |
| Ícone e splash do Vyron | ✅ núcleo petróleo/ciano (ícone, ícone adaptativo Android, splash, favicon). Acabamento animado do núcleo fica para o final |

## Fase 2 — Planner — 🟡 código completo; aguardando publicação das Edge Functions (segredo `SUPABASE_ACCESS_TOKEN`) e teste no aparelho
| Item | Status |
|---|---|
| Banco: projetos, tarefas/subtarefas, histórico de status, eventos (RRULE), exceções, lembretes, agendas externas | ✅ migration `20261202090000_planner.sql` aplicada; 16 testes pgTAP no CI |
| Regras de domínio em @vyron/core (recorrência, agenda do dia/semana/mês, prioridades) | ✅ fuso via Intl, RRULE (subconjunto, recusa o resto), exceções, agrupamento e rótulos de tarefas; 80 testes |
| Telas: Dia (tarefas + agenda), projetos, edição | ✅ Agenda do dia, navegação por semana, visão do mês, eventos com repetição e exceções, projetos (escolha, filtro, gerenciamento). Antes: Tarefas: faixa da semana, criação rápida no dia selecionado, atrasadas/hoje/sem data/concluídas, concluir com atualização otimista, edição (título, notas, data, hora, prioridade), subtarefas, exclusão com confirmação — testado no navegador com Supabase simulado. |
| Lembretes por notificação | 🟡 pg_cron (1/min) → Edge Function `reminders-dispatch` autenticada por segredo no Vault; antecedência na tarefa/evento; eventos recorrentes reagendam a próxima ocorrência. Publicação das funções via CI aguarda segredo `SUPABASE_ACCESS_TOKEN` |
| Leitura do Google Calendar (iCal) | ✅ leitor iCal em @vyron/core (13 testes), `calendar-sync` restrito a calendar.google.com, sincronização a cada hora e manual; eventos importados somente leitura |
| Ferramentas MCP do Planner + permissões por módulo | ✅ `vyron_get_context`, `planner_get_schedule`, `planner_list_tasks`, `planner_create_task`, `planner_update_task`, `planner_create_event`; permissão por módulo (padrão desligado) checada a cada chamada; chamadas registradas em `ai_tool_calls`; teste Deno de listagem/recusa no CI. Sem ferramentas de exclusão |

## Chat do Vyron dentro do app (decisão 2026-12-02)
A assinatura do Claude não pode ser usada dentro de outro app. Decisão: chat interno com provedores gratuitos —
**Mistral** (uso para treinamento desligado na conta) e **Groq** de reserva —, sem dados de saúde/finanças.
O conector MCP no app do Claude continua funcionando em paralelo.

| Item | Status |
|---|---|
| Ferramentas definidas uma vez (`_shared/ai`), usadas pelo MCP e pelo chat | ✅ |
| `ai-chat`: Mistral → Groq com troca automática, ids normalizados, até 6 rodadas, limite diário, histórico | ✅ 5 testes Deno com provedores simulados |
| Banco: `ai_conversations`, `ai_messages` (imutáveis), `ai_usage`; só o app acessa | ✅ migration + 4 testes pgTAP |
| App: aba Vyron vira chat; permissões em tela própria | ✅ testado no navegador (simulado) |
| Chaves `MISTRAL_API_KEY` / `GROQ_API_KEY` nos segredos das Edge Functions | — aguardando |

## Fase 3 — Rotinas, hábitos e Início — 🟡 código completo; aguardando teste no aparelho
Escolhas da usuária (2026-12-02): hábitos sim/não, quantidade com meta e dias fixos; rotinas com checklist ordenado,
horário + lembrete e por dia da semana; progresso com sequência, mapa de calor do ano e consistência %;
Início com anel do dia, resumo do Vyron e agenda/tarefas de hoje. Fora: "X vezes por semana", modo passo a passo,
sugestões da IA sobre hábitos, marcar hábitos no Início.

| Item | Status |
|---|---|
| @vyron/core: sequência, melhor sequência, consistência, mapa de calor, anel, resumo local | ✅ 13 testes |
| Banco: habits, habit_logs, routines, routine_items, routine_item_logs, daily_summaries; lembretes de hábito/rotina | ✅ 10 testes pgTAP |
| Aba Dia: rotinas (checklist) e hábitos (círculo ou −/+) do dia selecionado | ✅ testado no navegador (simulado) |
| Telas: lista de hábitos (mapa de calor, sequência, % do mês), hábito (estatísticas + edição), rotinas, rotina (passos ordenáveis) | ✅ |
| Lembretes: hábito (não avisa se já cumprido) e rotina; reagenda o próximo dia programado | ✅ |
| Início: anel do dia, resumo do Vyron (IA 1x/dia ou local), agenda e tarefas prioritárias | ✅ |
| IA: `habits_get_day`, `habits_log` (permissão "Rotinas e hábitos") | ✅ testes Deno |

## Fase 5 — Finanças — ✅ código completo (falta teste no APK com dados reais)
Escolhas da usuária (2026-12-03): contas com saldo, cartões e faturas, parcelamentos (sem investimentos);
categorias/subcategorias, recorrências, contas a pagar/receber, importação OFX/CSV; orçamento por categoria,
tags, metas de economia (sem foto de comprovante); relatórios de receitas×despesas, gastos por categoria,
patrimônio e previsão de 30 dias. Pedido extra: "disponível para gastar" e "se continuar assim, termino o mês com X",
e por categoria "limite X, sobra Y".

Definições adotadas: disponível = saldo das contas − contas a pagar até o fim do mês − faturas que vencem no mês
+ a receber no mês − aporte planejado das metas; previsão = disponível − ritmo diário de gasto variável × dias
restantes (nos primeiros 7 dias, mistura com a média do mês anterior). Finanças nunca vão para as IAs gratuitas;
a IA (conector do Claude) só LÊ — o banco recusa escrita de clientes OAuth.

| Item | Status |
|---|---|
| @vyron/core: fatura (fechamento/vencimento), parcelas por fatura, recorrência mensal (dia 31 → último dia), orçamento com ritmo e dia do estouro, disponível/previsão, OFX/CSV (formatos brasileiros), chave anti-duplicidade, esquemas de lançamento | ✅ 20 testes |
| Banco: contas, cartões, categorias (1 nível, lista inicial), lançamentos (despesa/receita/transferência/pagamento de fatura), parcelamentos, recorrências, contas a pagar/receber, orçamentos, metas e aportes; visões de saldo e fatura | ✅ aplicado; 14 testes pgTAP |
| Visão do mês (`financeOverview`): disponível, previsão, limite por categoria (inclui subcategorias; limite do mês prevalece sobre o fixo); parcelas com data mensal | ✅ 5 testes |
| Banco: compra parcelada gravada de uma vez (`create_card_installments`, confere soma e faturas consecutivas; IA não usa) | ✅ aplicado; 6 testes pgTAP |
| Telas: Finanças (disponível + cálculo aberto, limites, contas, fatura atual, últimos lançamentos), contas e cartões, novo lançamento (despesa/receita/transferência, cartão com parcelas e prévia das faturas, categoria/subcategoria, tags), lançamentos do mês, limites, fatura do cartão com registro de pagamento | ✅ testado no navegador com dados simulados |
| Contas a pagar/receber: quitar/desfazer numa transação só (`pay_bill`/`unpay_bill`), aviso às 9h (N dias antes, no dia, e no dia seguinte se vencida) | ✅ |
| Recorrências: lançadas de hora em hora pela função `finance-daily` (pg_cron), idempotente; ocorrências ainda não lançadas do mês entram no disponível; dia 31 → último dia do mês | ✅ |
| Metas: aporte/resgate com transferência opcional para a poupança (`add_goal_contribution`); contas Poupança ficam fora do disponível; aporte mensal planejado é descontado até ser feito | ✅ |
| Importação OFX/CSV: leitura no aparelho (UTF-8 ou Latin-1), revisão com "já importado" e "talvez duplicado", categoria sugerida pelo histórico, chave anti-duplicidade | ✅ |
| Relatórios: receitas × despesas (6 meses), gastos por categoria, patrimônio (contas − cartão), previsão de 30 dias com menor saldo | ✅ |
| Testes | core 152; pgTAP +10 (pagar/desfazer, metas, IA bloqueada) |

## Fase 6 — Remédios — ✅ código completo (falta teste no APK)
Escolhas da usuária (2026-12-02): horários fixos com dose; estoque e recompra; "Tomei/Pular" na notificação; reaviso se
não marcar. Medidas corporais e ciclo menstrual ficam para depois. Nenhuma IA acessa saúde (nem o conector do Claude).

| Item | Status |
|---|---|
| Core: doses por fuso (dias da semana, início/fim), dias de estoque, aviso de recompra (não avisa se o tratamento acaba antes) | ✅ 4 testes |
| Banco: `medications`, `medication_doses`; RLS só app (OAuth não lê); consentimento `health_data` exigido para gravar; estoque desconta/devolve por gatilho; app só altera o status da dose | ✅ aplicado; 13 testes pgTAP |
| Servidor: `reminders-dispatch` cria a dose e notifica (mensagem só de dados, categoria `dose`), reaviso único após 30 min, recompra às 9h; `dose-action` marca pelo botão com token aleatório por dose (hash no banco) | ✅ |
| App: consentimento LGPD, doses de hoje (tomei/pular/desfazer), lista com estoque, cadastro com vários horários, "comprei mais", excluir de vez; botões da notificação via tarefa em segundo plano | ✅ testado no navegador; botões só no APK |

## Fase 7 — Treinos — ✅ código completo (falta teste no APK)
Escolhas da usuária (2026-12-02): musculação (séries/carga) e cardio (tempo/distância/ritmo); fichas fixas A/B/C, dias na
semana com lembrete, biblioteca de exercícios; marcar série a série e recorde pessoal; evolução de carga, frequência
semanal e treino na tela Início. Não escolhidos: aulas/esportes, mobilidade, registro livre sem ficha, timer de descanso,
volume por grupo muscular.

| Item | Status |
|---|---|
| Core: 1RM estimado (Epley, até 12 reps), recordes (carga, melhor série, distância, ritmo; a primeira vez não conta), pré-preenchimento pela última sessão, evolução por dia, frequência semanal com sequência, fichas do dia | ✅ 6 testes |
| Banco: biblioteca (57 exercícios) + exercícios próprios, fichas, sessões, séries, meta semanal; só o app acessa (IA não lê); lembrete de treino na fila de lembretes | ✅ aplicado; 9 testes pgTAP |
| Servidor: lembrete no horário da ficha, reagendado para o próximo dia programado; não toca se a ficha já foi feita no dia | ✅ |
| App: Treinos (hoje, frequência com meta, fichas, últimos treinos), editor de ficha, treino ao vivo, evolução por exercício; card "Treino de hoje" em Início, Dia e Saúde | ✅ testado no navegador |

## Fase 8 — Nutrição — ✅ código completo (falta teste no APK)
Escolhas da usuária (2026-12-02): alimentos com quantidade (TACO) e refeições favoritas; meta de calorias e água; diário por
refeição e plano alimentar da nutricionista; resumo semanal e card na tela Início. Não escolhidos: registro rápido de kcal,
código de barras, macros como meta, lembrete de refeição, foto, cruzar com treinos.

| Item | Status |
|---|---|
| Core: nutrientes por quantidade, soma, busca sem acento, alimento próprio pelo rótulo, refeição pelo horário, resumo semanal (médias só de dias com registro; meta ±10%) | ✅ 5 testes |
| Banco: TACO 4ª ed. (597 alimentos, por 100 g; fonte github.com/raulfdm/taco-api, MIT) + alimentos próprios; diário com cópia dos valores; favoritas; água; metas; plano e marcações; só o app acessa | ✅ aplicado (TACO conferida por checksum); 8 testes pgTAP |
| App: Alimentação (dia, kcal/meta, macros, água, plano com segui/não segui, refeições, favoritas), adicionar alimento (busca, porções, cadastro pelo rótulo), plano, resumo da semana; card no Início; entrada na aba Saúde | ✅ testado no navegador |

## Finanças — inspiração Qelos (2026-12-11)
| Item | Status |
|---|---|
| "Livre" como número central + barra "já tem destino" (fixas, faturas, contas anuais, objetivos, dia a dia, livre) | ✅ |
| Contas anuais: provisão mensal até o vencimento, descontada do Livre (`annual_expenses`, 4 testes pgTAP) | ✅ |
| Vários gastos numa frase ("gastei 45 no almoço e 12 no uber"), categoria sugerida, confirmar item a item ou todos, Livre atualizado | ✅ |
| Cálculo do mês centralizado (`useMonthOverview`) para aba Finanças e assistente | ✅ |

## Finanças — inspiração SPI Finance (2026-12-12)
| Item | Status |
|---|---|
| "Precisa da sua atenção": limite estourado/85%, mês que não fecha, aporte do mês, gastos que se repetem (viram recorrência num toque), "você está indo bem"; "foi pontual" dispensa no mês | ✅ |
| "Posso comprar?" (tela, atalho e comando no assistente): Pode ir / Cabe com custo / Não recomendo, com motivo; "Decidir amanhã" cria tarefa com lembrete às 9h | ✅ |
| Mês por categoria: entrou, saiu, sobrou e categorias com ícone e cor | ✅ |
| Reserva de emergência pelos gastos reais (média dos últimos meses × 6; guardado = contas Poupança) | ✅ |
| Core: `detectRecurring`, `financeInsights`, `canIBuy`, `emergencyReserve` + comando "posso comprar" | ✅ 5 testes |

## Pendências
- IA do chat: Mistral recusou (402, plano gratuito indisponível para a conta). Chat roda só no Groq, com 2 modelos (gpt-oss-120b → llama-3.3-70b). Apagar o segredo `MISTRAL_API_KEY`.
- Advisor de performance (INFO): chaves estrangeiras compostas sem índice próprio — irrelevante no volume de uma usuária; revisar na fase de otimização.
- Backup semanal criptografado (`.github/workflows/backup.yml`) aguardando segredos `SUPABASE_DB_URL` e `BACKUP_PASSPHRASE`.
- Proteção contra senhas vazadas: recurso do plano Pro do Supabase (migrar antes de dados reais).
- Função `core-spike` removida do repositório; a versão publicada pode ser apagada no painel (inofensiva: só cálculo, exige login).
- Migrar o projeto Supabase para o plano Pro antes de guardar dados reais (backup diário).

## Próxima etapa
Fase 2 — Planner: tarefas, projetos, subtarefas, agenda dia/semana/mês, recorrência, lembretes, leitura do Google Calendar (iCal) e as ferramentas MCP do Planner com confirmação.

## Hábitos inspirados no HabitNow (2026-12-12)

- Cartão por hábito com ícone e cor, últimos 7 dias em círculos (feito, parcial, não feito, pendente, folga). Tocar marca/desmarca; segurar abre o dia.
- Dia do hábito: marcar ou ajustar quantidade e nota (até 500 caracteres). Zerar um dia com nota mantém a nota.
- Tela do hábito: pontuação 0–100 (média móvel exponencial dos dias programados, meia-vida ~13 dias), calendário do mês navegável (12 meses), barras semanais (12 semanas), notas recentes, escolha de ícone e cor.
- Banco: `habits.icon`, `habits.color` (chaves de listas fixas), `habit_logs.note`.
- Fora de propósito: cronômetro, listas, "X vezes por semana", temas coloridos.
