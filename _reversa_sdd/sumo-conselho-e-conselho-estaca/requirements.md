# Sumo Conselho e Conselho da Estaca (`sumo-conselho-e-conselho-estaca`)

> Especificação executável do módulo `sumo-conselho-e-conselho-estaca` extraída do código-fonte (commit `5e18644`).

## Visão Geral
Gerencia a agenda e as atas do Conselho da Estaca, escalas mensais de discursantes nos 4º domingos e conferências de ala, organizações e liderança da Estaca, perfis/responsabilidades do Sumo Conselho (`VA`, `RT`, `MORDOMIA`, `ORGANIZACAO`, `isAuditor`) e manuais/guias editáveis localmente.

## Responsabilidades
- Gerenciar reuniões do Conselho da Estaca (`StakeCouncilMeeting`) e agenda regular dominical (`StakeCouncilRegularSchedule`).
- Calcular 4º domingos e publicar escalas mensais de discursantes (`StakeSpeakingProgram`, `StakeSpeakingAssignment`).
- Gerenciar perfis do Sumo Conselho, mordomias, organizações da Estaca e designações (`stake-sumo-profiles.ts`, `stake-council-responsibilities.ts`, `stake-assignments.ts`, `stake-organizations.ts`).
- Disponibilizar guia de atuação e manual de mordomias com customizações locais no `LocalStorage`.

## Regras de Negócio
- Reuniões do Conselho da Estaca seguem o ciclo `scheduled` → `completed` | `canceled` (`lib/services/stake-council.ts:177-376`). 🟢
- `getFourthSundays` e `getFourthSundayDate` calculam automaticamente o 4º domingo de cada mês; escalas progridem por `draft` → `published` → `completed` | `canceled` (`lib/services/stake-schedules.ts:38-621`). 🟢
- Perfis do Sumo Conselho registram responsabilidades tipadas (`VA`, `RT`, `MORDOMIA`, `ORGANIZACAO`), indicador `isAuditor`, domingo de relatório e unidade/quórum designado (`lib/services/stake-sumo-profiles.ts:12-45`). 🟢
- Customizações do Guia do Sumo Conselho e do Manual de Mordomias são salvas em chaves isoladas do `LocalStorage` (`contagem_plus_guide_override_<stakeId>`, `contagem_plus_guide_draft_<topicId>`, `STEWARDSHIP_HANDBOOK_OVERRIDE_PREFIX`) fora de `DbData` (`_reversa_sdd/data-dictionary.md:24`). 🟢
- Contas do Sumo Conselho iniciam com `accessMode: 'restrito'` e permissão `'visualizar'` na maioria dos cards de Conselho, exceto `coordenacao_missionaria` (`'alterar'`) (`_reversa_sdd/permissions.md:27-37`). 🟢

## Requisitos Funcionais

| ID | Requisito | Prioridade | Critério de Aceite |
|----|-----------|-----------|-------------------|
| RF-01 | Criar, atualizar, concluir e cancelar reuniões do Conselho da Estaca com ata e participantes | Must | `createStakeCouncilMeeting`, `completeStakeCouncilMeeting` e `cancelStakeCouncilMeeting` respeitam transições válidas |
| RF-02 | Gerar e publicar escalas mensais de discursantes com cálculo dos 4º domingos | Should | `getFourthSundays` e `saveMonthSpeakingSchedule` associam unidades, grupos e oradores sem conflito |
| RF-03 | Gerenciar responsabilidades e mordomias do Sumo Conselho | Should | `saveStakeSumoProfile` persiste `VA`, `RT`, `MORDOMIA`, `ORGANIZACAO` e `isAuditor` |
| RF-04 | Editar e buscar tópicos do Guia de Atuação e Manual de Mordomias | Could | Overrides locais atualizam o conteúdo sem alterar defaults estáticos |

## Requisitos Não Funcionais

| Tipo | Requisito inferido | Evidência no código | Confiança |
|------|--------------------|---------------------|-----------|
| Autorização | Verificação explícita de permissão via `canManageCouncilMeetings` e `canEditCouncilSchedule` | `lib/services/stake-council.ts:703,761` | 🟢 |

> Inferido a partir do código. Validar se os overrides locais do guia/manual devem ser sincronizados para a Estaca no Supabase.

## Critérios de Aceitação

```gherkin
Dado o ano de 2026 e o mês de maio
Quando `getFourthSundayDate(2026, 5)` é chamado
Então retorna exatamente a data ISO do 4º domingo de maio de 2026

Dado uma reunião do Conselho da Estaca no estado `scheduled`
Quando `completeStakeCouncilMeeting` é executado com tópicos e apoios
Então o status transita para `completed` preservando a ata institucional
```

## Prioridade (MoSCoW)

| Requisito | MoSCoW | Justificativa |
|-----------|--------|---------------|
| RF-01 | Must | Registro oficial de deliberações e apoios/desobrigações do Conselho da Estaca |
| RF-02, RF-03 | Should | Coordenação recorrente do Sumo Conselho e discursantes mensais |
| RF-04 | Could | Consulta e personalização editorial de guias e mordomias |

> Prioridade inferida por frequência de chamada e posição na cadeia de dependências.

## Rastreabilidade de Código

| Arquivo | Função / Classe | Cobertura |
|---------|-----------------|-----------|
| `lib/services/stake-council.ts` | `createStakeCouncilMeeting`, `completeStakeCouncilMeeting`, `canManageCouncilMeetings` | 🟢 |
| `lib/services/stake-schedules.ts` | `getFourthSundays`, `getMonthSpeakingSchedule`, `publishStakeSpeakingProgram` | 🟢 |
| `lib/services/stake-sumo-profiles.ts` | `getStakeSumoProfiles`, `saveStakeSumoProfile` | 🟢 |
| `lib/services/stake-council-responsibilities.ts`, `stake-assignments.ts` | Responsabilidades e mapa do Sumo Conselho | 🟢 |
| `lib/services/stake-stewardships-handbook.ts`, `stake-sumo-guide.ts` | Manuais e guias editáveis | 🟢 |
