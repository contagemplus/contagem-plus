# Frequência, Visitantes e Rascunhos (`frequencia-visitantes-e-rascunhos`)

> Especificação executável do módulo `frequencia-visitantes-e-rascunhos` extraída do código-fonte (commit `5e18644`).

## Visão Geral
Orquestra o ciclo de lançamento da frequência dominical (reunião principal e grupos vinculados), registro de visitantes (contagem numérica e visitantes nominais identificados), justificativas de ausência de reunião, filtros históricos e permissões de lançamento retroativo emitidas pela Estaca.

## Responsabilidades
- Avaliar qual reunião abrir ou qual popup contextual exibir ao iniciar nova frequência (`evaluateNewFrequencyFlow`).
- Validar regras de calendário e unicidade antes do salvamento (`validateSave`).
- Registrar `AttendanceSession` (com `status`, `visitorsCount`, `identifiedVisitorIds`, `numericCount`, `onlineCount`, `rosterSnapshot`) e `AttendanceRecord` (com snapshots demográficos/nominais).
- Gerenciar justificativas de "Não houve reunião" (`no_meeting` + `cancelNoMeetingConfirmation`).
- Emitir e listar links temporários de lançamento retroativo (`retroactive-attendance.ts`).

## Regras de Negócio
- Sessões de frequência só podem ser salvas em domingos (`isDateSunday(selectedDateStr)`); datas fora de domingo são bloqueadas em `validateSave` com oferta do domingo anterior ou próximo disponível (`lib/attendance-save-flow.ts:76-92`). 🟢
- É garantida unicidade por tupla `(unitId, sessionDate, groupId)` (`lib/attendance-save-flow.ts:95-104`). 🟢
- Domingos futuros nunca são sugeridos nas opções de lacuna ou criação (`lib/attendance-save-flow.ts:149`), e `getPastSundaysInRange` só considera domingos estritamente anteriores à data de referência (`curStr < refStr`, `lib/attendance-utils.ts:207`). 🟢
- No 1º domingo do mês (`isFirstSundayOfMonth`), grupos vinculados participam conjuntamente na reunião principal, exibindo aviso específico (`lib/attendance-new-flow.ts:125-154`, `lib/attendance-utils.ts:34-41`). 🟢
- Somente sessões `status === 'completed'` compõem os indicadores de frequência média (`no_meeting` e `not_recorded` não derrubam médias). 🟢
- Cada `AttendanceRecord` grava snapshot nominal, gênero, nascimento e organização, e cada `AttendanceSession` grava `rosterSnapshot`, preservando histórico após transferências ou desligamentos (`lib/types.ts:196-228`). 🟢
- Rascunhos formais existem em coordenação missionária (`isDraft`), reorganização (`draft`), conferências (`draft` + `sessionStorage` para deltas) e guias; na chamada dominical atual não há autosave persistente antes do salvamento (`_reversa_sdd/domain.md:63`), mas o stakeholder confirmou em 2026-12-16 (`questions.md#pergunta-1`) que a chamada dominical **deve possuir autosave de rascunho** (evolutivo a implementar). 🟢

## Requisitos Funcionais

| ID | Requisito | Prioridade | Critério de Aceite |
|----|-----------|-----------|-------------------|
| RF-01 | Avaliar contexto de nova frequência considerando grupos vinculados e 1º domingo | Must | `evaluateNewFrequencyFlow` retorna `navigate`, `popup-not-sunday`, `popup-already-exists`, `select-meeting` ou `all-already-exists` |
| RF-02 | Bloquear salvamento fora de domingo, duplicado ou com domingos intermediários pendentes | Must | `validateSave` retorna `not-sunday`, `duplicate` ou `distant` (exceto quando `bypassDistant = true`) |
| RF-03 | Registrar visitantes anônimos (`visitorsCount`) e identificados (`identifiedVisitorIds`), presença online e modo numérico | Must | Sessão salva reflete exatamente visitantes vinculados, `onlineCount` e `rosterSnapshot` |
| RF-04 | Gerenciar estado `no_meeting` com justificativa e reset seguro | Should | `cancelNoMeetingConfirmation` limpa estado de justificativa de forma uniforme pelo X ou botão de retorno |
| RF-05 | Gerar e acompanhar permissões de lançamento retroativo pela Estaca | Should | `createRetroactiveLink` valida domingo, salva `RetroactivePermission` e gera URL direta + texto WhatsApp |

## Requisitos Não Funcionais

| Tipo | Requisito inferido | Evidência no código | Confiança |
|------|--------------------|---------------------|-----------|
| Integridade | Snapshots imutáveis por registro e sessão (`rosterSnapshot`, `memberNameSnapshot`) | `lib/types.ts:196-228` | 🟢 |
| Usabilidade | Detecção de domingos faltantes intermediários sem bloquear exceções confirmadas (`bypassDistant`) | `lib/attendance-save-flow.ts:107-170` | 🟢 |

> Inferido a partir do código. Validar política de rascunho/autosave para chamada dominical antes de refatorações maiores.

## Critérios de Aceitação

```gherkin
Dado uma unidade sem grupos vinculados em uma quarta-feira
Quando o usuário aciona nova frequência sem data específica
Então `evaluateNewFrequencyFlow` retorna `popup-not-sunday` apontando para o domingo anterior

Dado uma tentativa de salvar chamada em uma terça-feira
Quando `validateSave` é executado
Então retorna `type: "not-sunday"` e oferece opções de domingo anterior e próximo disponível

Dado um domingo sem sessão gravada selecionado pela Estaca nas últimas 26 semanas
Quando `createRetroactiveLink` é chamado para um domingo válido
Então uma `RetroactivePermission` com `status = "active"` é gravada e a URL retroativa é retornada
```

## Prioridade (MoSCoW)

| Requisito | MoSCoW | Justificativa |
|-----------|--------|---------------|
| RF-01, RF-02, RF-03 | Must | Fluxo operacional central do aplicativo Contagem+ |
| RF-04, RF-05 | Should | Tratamento de exceções dominicais e suporte retroativo da Estaca |

> Prioridade inferida por frequência de chamada e posição na cadeia de dependências.

## Rastreabilidade de Código

| Arquivo | Função / Classe | Cobertura |
|---------|-----------------|-----------|
| `lib/attendance-new-flow.ts` | `evaluateNewFrequencyFlow` | 🟢 |
| `lib/attendance-save-flow.ts` | `validateSave`, `cancelNoMeetingConfirmation` | 🟢 |
| `lib/attendance-utils.ts` | `isDateSunday`, `isFirstSundayOfMonth`, `getPastSundaysInRange` | 🟢 |
| `lib/services/retroactive-attendance.ts` | `getPendingSundaysForUnit`, `createRetroactiveLink`, `listRetroactivePermissions` | 🟢 |
| `lib/services/attendance-filter.ts` | Filtros de sessões e histórico | 🟢 |
