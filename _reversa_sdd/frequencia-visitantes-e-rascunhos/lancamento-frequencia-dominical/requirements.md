# Lançamento de Frequência Dominical (`frequencia-visitantes-e-rascunhos/lancamento-frequencia-dominical`)

> Caso de uso aninhado de `frequencia-visitantes-e-rascunhos` (`granularity = hybrid`).

## Visão Geral
Controla o início e o salvamento da chamada sacramental dominical da unidade principal e de seus grupos vinculados ativos, garantindo integridade de datas (somente domingos), unicidade e continuidade semanal.

## Responsabilidades
- Determinar fluxo inicial com base na data atual e grupos ativos (`evaluateNewFrequencyFlow`).
- Informar reunião conjunta no 1º domingo do mês.
- Validar integridade de data, unicidade e lacunas intermediárias antes de persistir (`validateSave`).
- Permitir registro nominal, numérico, online e justificativa `no_meeting`.

## Regras de Negócio
- Se hoje não for domingo e não houver `targetDate`, o fluxo oferece edição/criação para o domingo anterior (`lib/attendance-new-flow.ts:54-61`). 🟢
- Com grupos vinculados ativos e mais de uma reunião pendente, exibe seleção (`select-meeting`) sinalizando no 1º domingo que o grupo participa na reunião principal (`lib/attendance-new-flow.ts:125-169`). 🟢
- `validateSave` exige `isDateSunday(selectedDateStr)` e unicidade por `(unitId, sessionDate, groupId)` (`lib/attendance-save-flow.ts:76-104`). 🟢
- Se houver domingos sem registro entre a data escolhida e o domingo esperado (`expectedSunday`) e `!bypassDistant && !isEditing`, retorna `type: 'distant'` com atalhos para o domingo anterior e atual (apenas se hoje for domingo) (`lib/attendance-save-flow.ts:107-169`). 🟢

## Requisitos Funcionais

| ID | Requisito | Prioridade | Critério de Aceite |
|----|-----------|-----------|-------------------|
| RF-01 | Abrir chamada ou popup contextual conforme grupos ativos e dia da semana | Must | Com 1 reunião pendente navega direto; com >1 retorna `select-meeting` |
| RF-02 | Validar salvamento com 3 barreiras (domingo, unicidade, distância) | Must | Datas inválidas ou duplicadas bloqueiam gravação |
| RF-03 | Permitir alternar entre lançamento concluído e justificativa `no_meeting` | Should | Estado de confirmação cancelada reinicia via `cancelNoMeetingConfirmation` |

## Requisitos Não Funcionais

| Tipo | Requisito inferido | Evidência no código | Confiança |
|------|--------------------|---------------------|-----------|
| Consistência | Bloqueio de datas futuras nas sugestões de lacuna (`todayIsSunday` estrito) | `lib/attendance-save-flow.ts:149-161` | 🟢 |

> Inferido a partir do código. Validar com equipe de operações.

## Critérios de Aceitação

```gherkin
Dado uma unidade com 1 grupo vinculado ativo e ambas reuniões pendentes no domingo
Quando `evaluateNewFrequencyFlow` é chamado sem `targetGroupId`
Então retorna `type: "select-meeting"` listando a reunião principal e o grupo

Dado um salvamento duplicado para o mesmo `(unitId, sessionDate, groupId)` sem estar editando essa sessão
Quando `validateSave` é executado
Então retorna `type: "duplicate"` informando `existingId` e `nextAvailableDate`
```

## Prioridade (MoSCoW)

| Requisito | MoSCoW | Justificativa |
|-----------|--------|---------------|
| RF-01, RF-02 | Must | Núcleo diário/semanal do sistema nas unidades |
| RF-03 | Should | Fluxo de exceção quando não há reunião sacramental |

> Prioridade inferida por frequência de chamada e posição na cadeia de dependências.

## Rastreabilidade de Código

| Arquivo | Função / Classe | Cobertura |
|---------|-----------------|-----------|
| `lib/attendance-new-flow.ts` | `evaluateNewFrequencyFlow` | 🟢 |
| `lib/attendance-save-flow.ts` | `validateSave`, `cancelNoMeetingConfirmation` | 🟢 |
| `lib/attendance-utils.ts` | `isFirstSundayOfMonth`, `getNearestAvailableSunday` | 🟢 |
