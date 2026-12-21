# Lançamento de Frequência Dominical (`frequencia-visitantes-e-rascunhos/lancamento-frequencia-dominical`), Design Técnico

> Especificação técnica extraída do código legado (`commit 5e18644`).

## Interface

| Símbolo | Assinatura | Retorno | Observação |
|---------|-----------|---------|------------|
| `evaluateNewFrequencyFlow` | `(unitId, targetGroupId?, targetDate?)` | `NewFrequencyAction` | `lib/attendance-new-flow.ts:37` |
| `validateSave` | `(unitId, selectedDateStr, isEditing, sessionId, bypassDistant?, groupId?)` | `SaveValidationResult` | `lib/attendance-save-flow.ts:65` |
| `cancelNoMeetingConfirmation` | `()` | `CancelledNoMeetingConfirmationState` | `lib/attendance-save-flow.ts:47` |

## Fluxo Principal
1. `evaluateNewFrequencyFlow` verifica `db.getActiveGroupsForUnit(unitId)`.
2. Sem grupos ou com `targetGroupId` explícito, verifica se hoje é domingo e se já existe sessão em `db.getSessionByDate`.
3. Com grupos e sem seleção explícita, consolida `allMeetings` e `pendingMeetings` adicionando `firstSundayNotice` quando `isFirstSundayOfMonth(evalDate)`.
4. Na submissão, `validateSave` executa checagem de domingo, unicidade e lacuna intermediária (`distant`).

## Fluxos Alternativos
- **Unidade sem histórico prévio (`!hasPastSessions`):** pula checagem de distância (`lib/attendance-save-flow.ts:108-111`).
- **Confirmação explícita de domingo distante (`bypassDistant = true`):** permite salvar domingo antigo mesmo havendo lacunas mais recentes.

## Dependências
- `persistencia-e-servicos`: `db.getActiveGroupsForUnit`, `db.getSessionByDate`, `db.getSessions`, `db.getGroupSessions`.

## Decisões de Design Identificadas

| Decisão | Evidência no código | Confiança |
|---------|---------------------|-----------|
| Reunião principal identificada por `groupId = undefined` e grupos por `groupId` | `lib/attendance-new-flow.ts:92,131` | 🟢 |

## Estado Interno
- Sem estado persistente intermediário; estado do formulário vive em componentes React até confirmação.

## Observabilidade
- Retornos tipados para cada tipo de conflito (`not-sunday`, `duplicate`, `distant`). 🟢

## Riscos e Lacunas
- 🟢 **Autosave na chamada dominical (regra confirmada em `questions.md#pergunta-1`):** ausência atual de rascunho persistente identificada no legado; o stakeholder confirmou que a chamada dominical **deve ter autosave** para evitar perda de marcações em caso de fechamento acidental da aba (implementação futura).
