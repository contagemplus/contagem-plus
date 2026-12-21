# Conselho e Escalas de Discursantes (`sumo-conselho-e-conselho-estaca/conselho-e-escalas-discursantes`), Design Técnico

> Especificação técnica extraída do código legado (`commit 5e18644`).

## Interface

| Símbolo | Assinatura | Retorno | Observação |
|---------|-----------|---------|------------|
| `getStakeCouncilRegularSchedule` | `(stakeId)` | `StakeCouncilRegularSchedule` | `lib/services/stake-council.ts:483` |
| `getCouncilPotentialAttendees` | `(stakeId, ...)` | Lista de participantes | `lib/services/stake-council.ts:782` |
| `getMonthSpeakingSchedule` | `(stakeId, year, month)` | Escala mensal consolidada | `lib/services/stake-schedules.ts:309` |
| `saveMonthSpeakingSchedule` | `(...)` | Escala salva | `lib/services/stake-schedules.ts:434` |

## Fluxo Principal
1. Agenda regular determina sugestões de domingo/horário em `calculateSundayMeetingDefault`.
2. Reunião do Conselho é criada (`scheduled`), conduzida com presença e pautas (`minuteTopics`) e finalizada (`completed`).
3. Escala mensal calcula a data do 4º domingo (`getFourthSundayDate`), distribui líderes da Estaca (`getStakeLeadershipSpeakers`) pelas unidades/grupos (`getStakeScheduleUnits`, `getUnitGroupsForSchedule`) e progride até `published` / `completed`.

## Fluxos Alternativos
- **Cancelamento de escala ou reunião:** `cancelStakeSpeakingProgram` / `cancelStakeCouncilMeeting` alteram o status preservando o registro.

## Dependências
- `sumo-conselho-e-conselho-estaca`, `membros-familias-e-chamados`, `persistencia-e-servicos`.

## Decisões de Design Identificadas

| Decisão | Evidência no código | Confiança |
|---------|---------------------|-----------|
| Separação entre programa mensal (`StakeSpeakingProgram`) e designações por unidade/grupo (`StakeSpeakingAssignment`) | `lib/services/stake-schedules.ts:569-665` | 🟢 |

## Estado Interno
- `stakeCouncilMeetings`, `stakeCouncilSchedules`, `stakeSpeakingPrograms`, `stakeSpeakingAssignments` em `DbData`.

## Observabilidade
- Erros lançados por `requireStakeCouncilMeeting` em referências inválidas. 🟢

## Riscos e Lacunas
- 🟡 **Cache auxiliar de escala (`getScheduleStorageKey`):** garantir invalidação coerente ao editar escalas após migração para servidor.
