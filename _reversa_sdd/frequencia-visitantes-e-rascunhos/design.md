# Frequência, Visitantes e Rascunhos (`frequencia-visitantes-e-rascunhos`), Design Técnico

> Especificação técnica extraída do código legado (`commit 5e18644`).

## Interface

| Símbolo | Assinatura | Retorno | Observação |
|---------|-----------|---------|------------|
| `evaluateNewFrequencyFlow` | `(unitId: string, targetGroupId?: string \| null, targetDate?: string)` | `NewFrequencyAction` | `lib/attendance-new-flow.ts:37` |
| `validateSave` | `(unitId: string, selectedDateStr: string, isEditing: boolean, sessionId: string \| null, bypassDistant?: boolean, groupId?: string)` | `SaveValidationResult` | `lib/attendance-save-flow.ts:65` |
| `cancelNoMeetingConfirmation` | `()` | `CancelledNoMeetingConfirmationState` | `lib/attendance-save-flow.ts:47` |
| `getPendingSundaysForUnit` | `(unitId: string, limitWeeks?: number)` | `PendingSundayOption[]` | `lib/services/retroactive-attendance.ts:27` |
| `createRetroactiveLink` | `(input: { stakeId, unitId, targetSunday, reason, originUrl? })` | `GeneratedRetroactiveLinkResult` | `lib/services/retroactive-attendance.ts:79` |

## Fluxo Principal
1. Ao clicar para lançar frequência, a UI chama `evaluateNewFrequencyFlow(unitId, targetGroupId?, targetDate?)`.
2. Com base em `db.getActiveGroupsForUnit(unitId)`, no dia atual e na existência prévia de sessões, a função decide abrir o formulário direto (`navigate`), avisar sobre dia não-domingo (`popup-not-sunday`), sessão existente (`popup-already-exists`) ou seleção entre reunião principal e grupos (`select-meeting` / `all-already-exists`).
3. Na tela de lançamento, o usuário marca presenças nominais (ou contagem numérica), inclui visitantes (`visitorsCount` / `identifiedVisitorIds`) e opcionalmente `onlineCount`.
4. Antes de gravar, `validateSave` verifica domingo válido, não duplicidade `(unitId, sessionDate, groupId)` e domingos faltantes intermediários.
5. Ao confirmar, `AttendanceSession` (com `rosterSnapshot`) e `AttendanceRecord[]` (com snapshots nominais/demográficos) são gravados via `db`.

## Fluxos Alternativos
- **Não houve reunião:** usuário informa `justificationReason` e grava `status: 'no_meeting'`; cancelamento limpa o estado via `cancelNoMeetingConfirmation`.
- **Link retroativo:** Estaca lista domingos pendentes via `getPendingSundaysForUnit` (26 semanas) e emite link com token via `createRetroactiveLink`.

## Dependências
- `persistencia-e-servicos` (`db`, `AttendanceSession`, `AttendanceRecord`, `RetroactivePermission`).
- `membros-familias-e-chamados` (`Member`, `UnitGroup`, `getMembersForUnitAtDate`).

## Decisões de Design Identificadas

| Decisão | Evidência no código | Confiança |
|---------|---------------------|-----------|
| Snapshots em `AttendanceRecord` e `AttendanceSession.rosterSnapshot` para estabilidade histórica | `lib/types.ts:196-228` | 🟢 |
| Separação de fluxo puro (`evaluateNewFrequencyFlow`, `validateSave`) testável sem DOM | `lib/attendance-new-flow.ts`, `lib/attendance-save-flow.ts` | 🟢 |

## Estado Interno
- Coleções `sessions`, `records` e `retroactivePermissions` dentro de `DbData` (`contagem_plus_data_v3`).
- Estado local em React durante preenchimento da chamada dominical (sem autosave próprio no `LocalStorage`).

## Observabilidade
- Validações retornam uniões discriminadas (`NewFrequencyAction`, `SaveValidationResult`) sem silenciar bloqueios; erros de criação retroativa lançam exceções explícitas (`'Unidade não encontrada.'`, `'A data selecionada precisa ser um domingo.'`). 🟢

## Riscos e Lacunas
- 🟢 **Autosave de rascunho na chamada dominical (requisito confirmado em `questions.md#pergunta-1`):** no estado atual o fechamento da aba antes de salvar descarta marcações em memória; o stakeholder definiu que deve existir autosave de rascunho (evolutivo a implementar).
- 🟢 **Expiração automática de `RetroactivePermission` (regra confirmada em `questions.md#pergunta-2`):** o código atual cria com `status: 'active'` (`lib/services/retroactive-attendance.ts:101-112`) e marca `'used'` ao usar (`lib/storage.ts:2257-2262`), sem transição automática temporal; o stakeholder definiu que o link **deve expirar após 48h da criação e imediatamente após marcado como `'used'`** (implementação pendente para `01.03`/`02.04`).
