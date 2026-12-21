# Sumo Conselho e Conselho da Estaca (`sumo-conselho-e-conselho-estaca`), Design Técnico

> Especificação técnica extraída do código legado (`commit 5e18644`).

## Interface

| Símbolo | Assinatura | Retorno | Observação |
|---------|-----------|---------|------------|
| `createStakeCouncilMeeting` | `(input)` | `StakeCouncilMeeting` | `lib/services/stake-council.ts:177` |
| `completeStakeCouncilMeeting` | `(stakeId, meetingId, ...)` | `StakeCouncilMeeting` | `lib/services/stake-council.ts:321` |
| `canManageCouncilMeetings` | `(user)` | `boolean` | `lib/services/stake-council.ts:703` |
| `getFourthSundays` | `(year: number)` | `string[]` | `lib/services/stake-schedules.ts:38` |
| `publishStakeSpeakingProgram` | `(stakeId: string, programId: string)` | `StakeSpeakingProgram` | `lib/services/stake-schedules.ts:603` |
| `saveStakeSumoProfile` | `(profile: StakeSumoProfile)` | `StakeSumoProfile` | `lib/services/stake-sumo-profiles.ts:8` |

## Fluxo Principal
1. Em `/estaca/sumo/*` e `/estaca/conselho/*`, o usuário consulta o painel (`stake-sumo-home.ts`), reuniões de conselho (`stake-council.ts`) ou escalas mensais (`stake-schedules.ts`).
2. Ao criar uma reunião do conselho, `calculateSundayMeetingDefault` sugere data/horário/formato padrão a partir de `StakeCouncilRegularSchedule` e `getCouncilPotentialAttendees` lista participantes elegíveis.
3. Ao concluir a reunião, registra `minuteTopics`, `callingsSustained` e `callingsReleased` (consultando `getMemberCurrentCallingsForRelease`).
4. Nas escalas, `getMonthSpeakingSchedule` consolida os 4º domingos por unidade/grupo e publica/conclui o programa.

## Fluxos Alternativos
- **Edição de guia/manual:** alterações em tópicos do Guia do Sumo Conselho e Manual de Mordomias gravam overrides no `LocalStorage` sem alterar os textos-base em código.
- **Cancelamento de reunião ou escala:** transita para `canceled` mantendo histórico consultável.

## Dependências
- `persistencia-e-servicos` (`stakeCouncilMeetings`, `stakeCouncilSchedules`, `stakeSpeakingPrograms`, `stakeSpeakingAssignments`, `stakeSumoProfiles`, `stakeOrganizations`, `stakeCallings`, `stakeAssignments`).
- `membros-familias-e-chamados` (`Member`, chamados para desobrigação).

## Decisões de Design Identificadas

| Decisão | Evidência no código | Confiança |
|---------|---------------------|-----------|
| Overrides editoriais de guias e manuais armazenados fora de `DbData` | `lib/services/stake-sumo-guide.ts`, `stake-stewardships-handbook.ts` | 🟢 |
| Cálculo determinístico de enésimo domingo para escalas e agenda regular | `lib/services/stake-council.ts:562`, `lib/services/stake-schedules.ts:38` | 🟢 |

## Estado Interno
- Coleções de Conselho/Sumo em `DbData` (`contagem_plus_data_v3`).
- `LocalStorage['contagem_plus_guide_override_<stakeId>']`, `LocalStorage['contagem_plus_guide_draft_<topicId>']`, `STEWARDSHIP_HANDBOOK_OVERRIDE_PREFIX`, `getScheduleStorageKey`.

## Observabilidade
- `requireStakeCouncilMeeting` lança erro explícito quando reunião não existe; formatação textual via `formatAnnouncementUnits`. 🟢

## Riscos e Lacunas
- 🟡 **Overrides locais não compartilhados entre dispositivos:** personalizações do Guia/Manual feitas no `LocalStorage` ficam presas ao navegador atual até migrarem para tabela no Postgres (`02.03`/`02.05`).
