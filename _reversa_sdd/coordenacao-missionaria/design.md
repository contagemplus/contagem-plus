# Coordenação Missionária (`coordenacao-missionaria`), Design Técnico

> Especificação técnica extraída do código legado (`commit 5e18644`).

## Interface

| Símbolo | Assinatura | Retorno | Observação |
|---------|-----------|---------|------------|
| `getGuidedMeetingData` | `(params)` | `GuidedMeetingData` | Carrega pessoas elegíveis, ações e histórico (`lib/services/missionary-guided-service.ts:2267`) |
| `saveGuidedMeeting` | `(params)` | `MissionaryCoordinationMeeting` | Persiste reunião/rascunho, patches de marcos e ações (`lib/services/missionary-guided-service.ts:2790`) |
| `discardGuidedMeetingDraft` | `(meetingId: string)` | `void` | Remove rascunho (`lib/services/missionary-guided-service.ts:3072`) |
| `getOneTimeMilestoneLock` | `(member, milestoneKey)` | `LockInfo` | Bloqueia marcos únicos (`lib/services/missionary-guided-service.ts:967`) |
| `getMissionaryCoordinationMonthlyDashboard` | `(stakeId, year, month)` | `DashboardData` | Consolida semanas `week1..week6` (`lib/services/stake-mission-coordination.ts:627`) |
| `isMissionaryDraftVisibleToUser` | `(meeting, user)` | `boolean` | Regra de privacidade de rascunho (`lib/services/stake-mission-coordination.ts:550`) |

## Fluxo Principal
1. Em `/unidade/membros/missao/reuniao` (ou `[id]`), a UI chama `getGuidedMeetingData`, que combina `resolvePersonEligibility`, `sortEligiblePeopleByPriority`, `hydrateMemberCovenantProgress` e ações pendentes (`getPendingMissionaryActions`).
2. Durante o preenchimento, marcos únicos já concluídos são protegidos por `getOneTimeMilestoneLock`.
3. O usuário pode salvar como rascunho (`isDraft: true`) associado a `createdByUserId` ou concluir (`isDraft: false`).
4. Ao concluir, `saveGuidedMeeting` grava `MissionaryCoordinationMeeting`, atualiza `Member.covenantProgress`, gera novas `MissionaryCoordinationAction`s e atualiza o status semanal (`MissionaryCoordinationStatus`).
5. A Estaca acompanha os status mensais em `/estaca/sumo/coordenacao-missionaria/*` via `getMissionaryCoordinationMonthlyDashboard`.

## Fluxos Alternativos
- **Descarte de rascunho:** `discardGuidedMeetingDraft` remove a reunião em rascunho sem alterar `Member.covenantProgress`.
- **Resumo WhatsApp:** `buildGuidedMeetingWhatsAppSummary` formata participantes, marcos e ações para compartilhamento manual.

## Dependências
- `persistencia-e-servicos` (`missionaryCoordinationMeetings`, `missionaryCoordinationStatuses`, `missionaryActions`, `members`).
- `membros-familias-e-chamados` (`Member`, `getWardResponsibleDirectory`).
- `auth-e-acesso` (`User`, permissões de `coordenacao_missionaria` e `missionary_coordination`).

## Decisões de Design Identificadas

| Decisão | Evidência no código | Confiança |
|---------|---------------------|-----------|
| Armazenamento de marcos do Caminho do Convênio diretamente em `Member.covenantProgress` + histórico em `MissionaryCoordinationMeeting` | `lib/services/missionary-guided-service.ts:998,2790` | 🟢 |
| Visibilidade privada de rascunhos via `isMissionaryDraftVisibleToUser` | `lib/services/stake-mission-coordination.ts:550` | 🟢 |

## Estado Interno
- Coleções `missionaryCoordinationMeetings`, `missionaryCoordinationStatuses`, `missionaryActions`, `stakeMissionCoordinations` e `Member.covenantProgress` em `DbData`.
- Override local do guia em `LocalStorage` (`getMissionaryGuideStorageKey`).

## Observabilidade
- `getMissionaryQualityMetrics` (`lib/services/missionary-guided-service.ts:3162`) calcula métricas de qualidade do preenchimento missionário. 🟢

## Riscos e Lacunas
- 🟢 **Retenção histórica de notas missionárias confirmada (`questions.md#pergunta-8`):** `coordinationNotes` e `friendInfo.notes` permanecem registradas no histórico sem expurgo automático.
- 🔴 **Políticas RLS para dados sensíveis (LGPD):** exigir isolamento rigoroso por `unit_id` e perfis autorizados via RLS na Fase `02.03` e anonimização em logs/testes.
- 🟡 **Complexidade de `missionary-guided-service.ts` (~4000 linhas):** forte candidato à modularização na etapa `01.04` (`untangle-codebase`).
