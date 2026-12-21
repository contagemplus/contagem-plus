# Coordenação Missionária (`coordenacao-missionaria`), Tarefas de Implementação

> Tarefas extraídas para refatoração (`01.04`), privacidade (`01.10`) e RLS Supabase (`02.03`).

## Pré-requisitos
- [ ] `persistencia-e-servicos`, `membros-familias-e-chamados` e `auth-e-acesso` disponíveis.

## Tarefas

- [ ] T-01, Preservar regras de elegibilidade, prioridade semanal e trava de marcos únicos
  - Origem no legado: `lib/services/missionary-guided-service.ts:631-1000,2105`
  - Critério de pronto: Elegibilidade e travas de marcos únicos mantêm comportamento idêntico nos testes existentes.
  - Confiança: 🟢

- [ ] T-02, Preservar fluxo completo de `getGuidedMeetingData`, `saveGuidedMeeting` e `discardGuidedMeetingDraft`
  - Origem no legado: `lib/services/missionary-guided-service.ts:2267-3109`
  - Critério de pronto: Salvar rascunho não publica marcos finais indevidos; concluir atualiza ações e status semanal.
  - Confiança: 🟢

- [ ] T-03, Preservar painel mensal da Estaca, permissões e privacidade de rascunhos
  - Origem no legado: `lib/services/stake-mission-coordination.ts:480-1143`
  - Critério de pronto: `isMissionaryDraftVisibleToUser` e `canUserEditUnitMissionaryCoordination` bloqueiam acessos indevidos.
  - Confiança: 🟢

## Tarefas de Teste

- [ ] TT-01, Testar criação, edição privada e conclusão de rascunho de reunião guiada (ver `requirements.md`, Critérios de Aceitação)
- [ ] TT-02, Testar trava de marco único concluído em `getOneTimeMilestoneLock`
- [ ] TT-03, Testar cálculo semanal `week1..week6` em `getMissionaryCoordinationMonthlyDashboard`

## Tarefas de Migração de Dados

- [ ] TM-01, Modelar tabelas `missionary_meetings`, `missionary_actions`, `missionary_statuses` e `member_covenant_progress` no Postgres com RLS isolando notas e rascunhos por `unit_id` e `created_by_user_id` (`02.03`)

## Ordem Sugerida
1. `T-01` → `T-02` → `T-03`.

## Lacunas Pendentes (🔴)
- Definir política definitiva de retenção/anonimização de notas de ministração e acompanhamento missionário na etapa `01.10` e `03.09`.
