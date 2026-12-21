# Reunião Guiada e Rascunhos (`coordenacao-missionaria/reuniao-guiada-e-rascunhos`), Design Técnico

> Especificação técnica extraída do código legado (`commit 5e18644`).

## Interface

| Símbolo | Assinatura | Retorno | Observação |
|---------|-----------|---------|------------|
| `getGuidedMeetingData` | `(params)` | `GuidedMeetingData` | `lib/services/missionary-guided-service.ts:2267` |
| `saveGuidedMeeting` | `(params)` | `MissionaryCoordinationMeeting` | `lib/services/missionary-guided-service.ts:2790` |
| `discardGuidedMeetingDraft` | `(meetingId: string)` | `void` | `lib/services/missionary-guided-service.ts:3072` |
| `getWardResponsibleDirectory` | `(unitId: string)` | `WardResponsibleDirectory` | `lib/services/missionary-guided-service.ts:1976` |

## Fluxo Principal
1. Ao abrir `/unidade/membros/missao/reuniao` (ou `[id]`), `getGuidedMeetingData` recupera eventual rascunho visível ao usuário, ações pendentes e pessoas elegíveis ordenadas por prioridade.
2. O usuário registra discussões, respostas multi-seleção (`MULTI_ANSWER_SEPARATOR = ' · '`), marcos do Caminho do Convênio e novas ações com `resolveConcreteDueDate`.
3. Ao clicar em salvar rascunho, grava `isDraft: true`; ao concluir, grava `isDraft: false`, aplica patches no `Member.covenantProgress` e atualiza `MissionaryCoordinationStatus`.

## Fluxos Alternativos
- **Descartar rascunho:** `discardGuidedMeetingDraft` apaga apenas o registro em rascunho.
- **Compartilhar resumo:** `buildGuidedMeetingWhatsAppSummary` gera texto resumido após conclusão.

## Dependências
- `coordenacao-missionaria`, `membros-familias-e-chamados`, `persistencia-e-servicos`.

## Decisões de Design Identificadas

| Decisão | Evidência no código | Confiança |
|---------|---------------------|-----------|
| Armazenar rascunhos na mesma coleção `missionaryCoordinationMeetings` diferenciados por `isDraft` | `lib/types.ts:831`, `lib/services/missionary-guided-service.ts:2790` | 🟢 |

## Estado Interno
- `missionaryCoordinationMeetings`, `missionaryActions`, `missionaryCoordinationStatuses` em `DbData`.

## Observabilidade
- `getMissionaryQualityMetrics` e resumo `summarySnapshot` gravado na conclusão. 🟢

## Riscos e Lacunas
- 🟡 **Acoplamento alto em `missionary-guided-service.ts`:** separar funções puras de elegibilidade/sugestão das operações de persistência durante `01.04`.
