# Coordenação Missionária (`coordenacao-missionaria`)

> Especificação executável do módulo `coordenacao-missionaria` extraída do código-fonte (commit `5e18644`).

## Visão Geral
Gerencia a reunião semanal guiada de coordenação missionária nas unidades, o acompanhamento do Caminho do Convênio (`MemberCovenantProgress`), as ações atribuídas a responsáveis, o painel mensal da Estaca (`week1..week6`) e o Guia Prático de Atuação Missionária.

## Responsabilidades
- Preparar, salvar e descartar rascunhos da reunião guiada (`getGuidedMeetingData`, `saveGuidedMeeting`, `discardGuidedMeetingDraft`).
- Avaliar elegibilidade e prioridade semanal de amigos da Igreja, novos membros e membros retornando (`resolvePersonEligibility`, `isPersonWeeklyPriority`).
- Travar marcos únicos do Caminho do Convênio após conclusão (`getOneTimeMilestoneLock`).
- Controlar visibilidade de rascunhos e permissões de edição (`isMissionaryDraftVisibleToUser`, `getUserMissionaryPermissions`).
- Consolidar o painel mensal da Estaca por semana (`getMissionaryCoordinationMonthlyDashboard`) e disponibilizar guia pesquisável (`stake-missionary-guide.ts`).

## Regras de Negócio
- Pessoas elegíveis na reunião guiada são classificadas em amigos da Igreja, novos membros ou membros retornando com base em `resolvePersonEligibility` (`lib/services/missionary-guided-service.ts:631`). 🟢
- Marcos únicos do Caminho do Convênio (`ONE_TIME_MILESTONE_COMPLETED_VALUES`) recebem trava via `getOneTimeMilestoneLock` após concluídos, impedindo regressão acidental (`lib/services/missionary-guided-service.ts:952-997`). 🟢
- Rascunhos salvos com `isDraft === true` possuem visibilidade restrita por autor ou usuário autorizado em `isMissionaryDraftVisibleToUser` (`lib/services/stake-mission-coordination.ts:550`). 🟢
- Contas da Estaca e Sumo Conselho têm acesso padrão `'alterar'` no card `coordenacao_missionaria` (`_reversa_sdd/permissions.md:30`), enquanto usuários de unidade com escopo `missionary_coordination` acessam exclusivamente `/unidade/membros/missao*`. 🟢
- O guia prático missionário usa overrides locais no `LocalStorage` (`getMissionaryGuideStorageKey`) fora de `DbData` (`_reversa_sdd/data-dictionary.md:24`). 🟢

## Requisitos Funcionais

| ID | Requisito | Prioridade | Critério de Aceite |
|----|-----------|-----------|-------------------|
| RF-01 | Preparar dados da reunião guiada com histórico, elegibilidade e ações pendentes | Must | `getGuidedMeetingData` retorna lista priorizada, histórico por pessoa e ações abertas |
| RF-02 | Salvar reunião guiada concluída ou como rascunho privado (`isDraft`) | Must | `saveGuidedMeeting` persiste discussões, atualiza `covenantProgress` e cria `MissionaryCoordinationAction`s |
| RF-03 | Bloquear alteração retroativa em marcos únicos já concluídos | Should | `getOneTimeMilestoneLock` sinaliza bloqueio quando marco único foi concluído |
| RF-04 | Gerenciar status semanal (`week1..week6`) e painel mensal da Estaca | Should | `getMissionaryCoordinationMonthlyDashboard` e `saveUnitMissionaryWeekStatus` refletem status por unidade/mês/ano |
| RF-05 | Gerar resumo formatado para WhatsApp e consultar guia prático com snippets | Could | `buildGuidedMeetingWhatsAppSummary` e `searchMissionaryGuideWithSnippets` retornam textos coerentes |

## Requisitos Não Funcionais

| Tipo | Requisito inferido | Evidência no código | Confiança |
|------|--------------------|---------------------|-----------|
| Privacidade | Restrição de visualização de rascunhos privados e notas sensíveis por escopo | `lib/services/stake-mission-coordination.ts:550`, `lib/services/account-permissions.ts` | 🟢 |
| Consistência | Bloqueio de marcos únicos e separação entre rascunho e reunião concluída | `lib/services/missionary-guided-service.ts:952-997,2790-3072` | 🟢 |

> Inferido a partir do código. Validar regras de retenção e sigilo de `coordinationNotes` / `ministrationNotes` na etapa `01.10`.

## Critérios de Aceitação

```gherkin
Dado uma reunião guiada salva com `isDraft = true` pelo Usuário A
Quando outro usuário sem permissão de visualização consulta as reuniões da unidade
Então `isMissionaryDraftVisibleToUser` oculta o rascunho privado

Dado um novo membro com marco único do Caminho do Convênio já concluído
Quando `getOneTimeMilestoneLock` avalia o marco na reunião seguinte
Então retorna bloqueio ativo preservando a data original de conclusão
```

## Prioridade (MoSCoW)

| Requisito | MoSCoW | Justificativa |
|-----------|--------|---------------|
| RF-01, RF-02 | Must | Núcleo da coordenação missionária semanal nas unidades |
| RF-03, RF-04 | Should | Integridade dos marcos e acompanhamento mensal pela Estaca |
| RF-05 | Could | Conveniência operacional de comunicação e consulta ao guia |

> Prioridade inferida por frequência de chamada e posição na cadeia de dependências.

## Rastreabilidade de Código

| Arquivo | Função / Classe | Cobertura |
|---------|-----------------|-----------|
| `lib/services/missionary-guided-service.ts` | `getGuidedMeetingData`, `saveGuidedMeeting`, `discardGuidedMeetingDraft`, `getOneTimeMilestoneLock`, `buildGuidedMeetingWhatsAppSummary` | 🟢 |
| `lib/services/stake-mission-coordination.ts` | `getMissionaryCoordinationMonthlyDashboard`, `isMissionaryDraftVisibleToUser`, `getUserMissionaryPermissions` | 🟢 |
| `lib/services/stake-missionary-guide.ts` | `searchMissionaryGuideWithSnippets` | 🟢 |
| `components/stake/missionary/guided-meeting/*` | UI da reunião guiada e pickers de responsáveis | 🟢 |
