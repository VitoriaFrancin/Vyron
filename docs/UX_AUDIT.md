# Revisão de UX/UI — 2026-12-08

## Problemas encontrados (antes)

| Problema | Onde | Impacto |
|---|---|---|
| Botão "Voltar" no fim de 34 telas | todas as telas internas | Para voltar era preciso rolar até o fim; padrão de site, não de app |
| Mesmo botão "+" redondo copiado em 8 telas, trilhas de progresso em 6 | telas de lista | Inconsistência e manutenção cara |
| Assistente só com texto livre; sugestões genéricas | aba Vyron | Não dava para saber o que ele faz; respostas longas em texto |
| Resumo financeiro impossível pelo chat (regra: finanças não vão para IA gratuita) | aba Vyron | Pedido natural sem resposta |
| Após a IA agir, hábitos e rotinas não eram atualizados na tela | chat → hábitos | Dado desatualizado até recarregar |
| Sem retorno de sucesso/erro padronizado; "Salvo." solto em algumas telas | formulários | Usuária não sabe se a ação deu certo |
| Carregamento com "rodinha" em todo lugar | telas de dados | Salto de layout ao carregar |
| Títulos de 44 px, entrelinha apertada, fonte do sistema sem limite | todas | Texto cortado e quebrado no Android |
| Barra de abas cobria o campo de digitação com o teclado aberto | Android | Campo escondido |
| Brilho (glow) forte em botões, cards e orbe | visual | Aparência "neon" |

## O que mudou

- **Design system**: paleta nova (tokens), escala tipográfica para celular, componentes `IconButton`, `ActionTile`,
  `ProgressBar`, `Skeleton`/`SkeletonCard`, `Sheet` (bottom sheet), `Toast` (aviso com desfazer), `TextInput` com limite
  de escala; vibração curta (`haptic`) em botões, chips e abas; estados de toque, foco e hover (web).
- **Navegação**: barra inferior fixa com o Vyron no centro; some com o teclado aberto. Telas internas com voltar no topo
  (`Screen` detecta se está numa aba). Transição lateral entre telas.
- **Assistente**: tela inicial com orbe, saudação e 4 atalhos reais; campo de comando fixo; atalhos rápidos acima do
  campo; histórico de conversas em bottom sheet; indicador de etapas ("Pensando…", "Consultando seus dados…");
  erro com "Tentar de novo"; ferramentas usadas pela IA aparecem como "✓ consultou a agenda"; listas e negrito formatados.
- **Comandos resolvidos no aparelho (sem IA)** — `parseCommand` em `@vyron/core`, 7 testes:
  - "resumo financeiro" → cartão com disponível, previsão, limites e vencimentos (dados reais);
  - "meu dia" / "o que tenho amanhã" → cartão com compromissos, tarefas, hábitos, doses e treino;
  - "bebi 300 ml" → registra na hora, com Desfazer;
  - "gastei 32,50 no uber no nubank" → rascunho com conta/cartão sugerido; só grava ao tocar em Confirmar.

## Limitações declaradas (não simuladas)

- Os cartões de comandos locais ficam só na sessão; o histórico salvo é o da IA.
- A IA do chat (Groq) só acessa agenda e hábitos, conforme as permissões; finanças e saúde nunca vão para ela.
- Voz: fase final do roadmap; não há botão de microfone até existir de verdade.

## Segunda rodada (2026-12-09)

- Formulários (tarefa, evento, hábito, rotina, ficha, remédio, perfil, conta, cartão, recorrência, meta, aporte, conta a
  pagar, lançamento, alimento) avisam com `Toast`; o "Salvo." solto saiu das telas.
- 32 indicadores de carregamento trocados por `SkeletonCard`.
- Início: progresso do dia + resumo do Vyron + campo "Perguntar ou registrar algo…" num único cartão.
- Teste: 23 telas sem rolagem lateral em 320, 360, 390 e 430 px.

## Próximos passos de UX

- Validar no Android real (prints) — fonte, teclado e vibração só aparecem no aparelho.
