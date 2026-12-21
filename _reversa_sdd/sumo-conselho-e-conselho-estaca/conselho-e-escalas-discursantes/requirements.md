# Conselho e Escalas de Discursantes (`sumo-conselho-e-conselho-estaca/conselho-e-escalas-discursantes`)

> Caso de uso aninhado de `sumo-conselho-e-conselho-estaca` (`granularity = hybrid`).

## Visão Geral
Detalha o gerenciamento operacional das reuniões do Conselho da Estaca (com pauta, apoios e desobrigações) e das escalas mensais de discursantes designados para os 4º domingos nas unidades e grupos vinculados.

## Responsabilidades
- Configurar agenda regular de domingos do conselho (`DEFAULT_COUNCIL_REGULAR_SCHEDULE`).
- Criar/editar reuniões, selecionar participantes elegíveis e encerrar com tópicos de ata e chamados apoiados/desobrigados.
- Montar, publicar e concluir escalas mensais de discursantes (`StakeSpeakingProgram` + `StakeSpeakingAssignment`).
- Gerar textos de anúncio formatados para compartilhamento (`formatAnnouncementUnits`).

## Regras de Negócio
- `canManageCouncilMeetings` e `canEditCouncilSchedule` restringem mutações a perfis autorizados (`lib/services/stake-council.ts:703,761`). 🟢
- `getMemberCurrentCallingsForRelease` consulta os chamados vigentes do membro para alimentar a lista de desobrigações na ata do conselho (`lib/services/stake-council.ts:888`). 🟢
- Escalas de discursantes utilizam `getFourthSundayDate` e suportam atribuição por unidade ou grupo vinculado (`getUnitGroupsForSchedule`, `lib/services/stake-schedules.ts:50,661`). 🟢
- Apenas escalas publicadas (`published`) e concluídas (`completed`) refletem programação oficial; `draft` e `canceled` são isolados conforme fluxo de estados (`_reversa_sdd/state-machines.md:61-75`). 🟢

## Requisitos Funcionais

| ID | Requisito | Prioridade | Critério de Aceite |
|----|-----------|-----------|-------------------|
| RF-01 | Agendar e lavrar ata de reunião do Conselho da Estaca | Must | Ata salva tópicos, presentes, apoios e desobrigações |
| RF-02 | Montar e publicar escala mensal de discursantes para unidades e grupos | Should | Escala associada ao 4º domingo transita de `draft` para `published` e gera texto de anúncio |

## Requisitos Não Funcionais

| Tipo | Requisito inferido | Evidência no código | Confiança |
|------|--------------------|---------------------|-----------|
| Consistência | Validação de existência via `requireStakeCouncilMeeting` antes de mutações | `lib/services/stake-council.ts:158` | 🟢 |

> Inferido a partir do código. Validar formato de publicação/anúncio com usuários da Presidência.

## Critérios de Aceitação

```gherkin
Dado uma escala mensal criada em rascunho (`draft`) para o 4º domingo
Quando o administrador aciona `publishStakeSpeakingProgram`
Então o status muda para `published` e registra `publishedAt`

Dado uma tentativa de atualizar uma reunião inexistente via `requireStakeCouncilMeeting`
Quando o método busca o `meetingId`
Então lança erro explícito impedindo gravação órfã
```

## Prioridade (MoSCoW)

| Requisito | MoSCoW | Justificativa |
|-----------|--------|---------------|
| RF-01 | Must | Governança mensal do Conselho da Estaca |
| RF-02 | Should | Planejamento mensal de discursantes nas alas/ramos |

> Prioridade inferida por frequência de chamada e posição na cadeia de dependências.

## Rastreabilidade de Código

| Arquivo | Função / Classe | Cobertura |
|---------|-----------------|-----------|
| `lib/services/stake-council.ts` | `createStakeCouncilMeeting`, `completeStakeCouncilMeeting`, `getCouncilPotentialAttendees`, `getMemberCurrentCallingsForRelease` | 🟢 |
| `lib/services/stake-schedules.ts` | `getMonthSpeakingSchedule`, `saveMonthSpeakingSchedule`, `publishStakeSpeakingProgram`, `completeStakeSpeakingProgram` | 🟢 |
