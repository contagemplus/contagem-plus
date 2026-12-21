# Reunião Guiada e Rascunhos (`coordenacao-missionaria/reuniao-guiada-e-rascunhos`)

> Caso de uso aninhado de `coordenacao-missionaria` (`granularity = hybrid`).

## Visão Geral
Detalha a condução passo a passo da reunião semanal de coordenação missionária, incluindo rascunho privado (`isDraft`), revisão de ações anteriores, atualização de marcos do Caminho do Convênio e criação de novas ações com responsável e prazo.

## Responsabilidades
- Selecionar participantes e formato (`presencial` / `online`).
- Revisar status das ações anteriores (`completed`, `not_completed`, `in_progress`, `unverified`, `cancelled`).
- Listar pessoas elegíveis priorizadas (`sortEligiblePeopleByPriority`) e aplicar atualizações no Caminho do Convênio.
- Permitir salvar como rascunho privado (`isDraft: true`) ou concluir reunião (`isDraft: false`) com resumo para WhatsApp.

## Regras de Negócio
- Apenas o autor ou perfil autorizado visualiza rascunhos com `isDraft === true` (`isMissionaryDraftVisibleToUser`, `lib/services/stake-mission-coordination.ts:550`). 🟢
- `discardGuidedMeetingDraft` remove o rascunho sem persistir mutações definitivas no histórico concluído (`lib/services/missionary-guided-service.ts:3072`). 🟢
- Ações criadas passam pelos estados documentados em `_reversa_sdd/state-machines.md:102-114` (`planned` → `in_progress` | `completed` | `not_completed` | `reviewed` | `unverified` | `cancelled`). 🟢
- O picker de responsáveis (`responsible-search-picker.tsx`) consulta o diretório local (`getWardResponsibleDirectory`, `lib/services/missionary-guided-service.ts:1976`). 🟢

## Requisitos Funcionais

| ID | Requisito | Prioridade | Critério de Aceite |
|----|-----------|-----------|-------------------|
| RF-01 | Carregar participantes, ações anteriores e pessoas elegíveis para a semana | Must | `getGuidedMeetingData` retorna estrutura completa pronta para edição |
| RF-02 | Salvar rascunho privado e retomar edição posteriormente | Must | Reunião salva com `isDraft = true` pode ser reaberta pelo autor e descartada se desejado |
| RF-03 | Concluir reunião atualizando ações, marcos do convênio e status mensal | Must | `saveGuidedMeeting` com `isDraft = false` atualiza `MissionaryCoordinationStatus` da semana |

## Requisitos Não Funcionais

| Tipo | Requisito inferido | Evidência no código | Confiança |
|------|--------------------|---------------------|-----------|
| Privacidade | Isolamento de rascunho (`createdByUserId`) até conclusão oficial | `lib/services/stake-mission-coordination.ts:550` | 🟢 |

> Inferido a partir do código. Validar se rascunho em edição também deve disparar autosave periódico no cliente.

## Critérios de Aceitação

```gherkin
Dado uma reunião guiada em andamento na Unidade Exemplo 1
Quando o líder salva como rascunho (`isDraft = true`)
Então o registro fica visível para o autor retomar e não conta como semana concluída no painel da Estaca

Dado uma reunião concluída (`isDraft = false`) com nova ação atribuída a um responsável
Quando `saveGuidedMeeting` finaliza
Então a ação é salva com `status = "planned"` e o status da semana é marcado como `completed`
```

## Prioridade (MoSCoW)

| Requisito | MoSCoW | Justificativa |
|-----------|--------|---------------|
| RF-01, RF-02, RF-03 | Must | Fluxo central da reunião semanal de coordenação missionária |

> Prioridade inferida por frequência de chamada e posição na cadeia de dependências.

## Rastreabilidade de Código

| Arquivo | Função / Classe | Cobertura |
|---------|-----------------|-----------|
| `lib/services/missionary-guided-service.ts` | `getGuidedMeetingData`, `saveGuidedMeeting`, `discardGuidedMeetingDraft`, `getWardResponsibleDirectory` | 🟢 |
| `lib/services/stake-mission-coordination.ts` | `isMissionaryDraftVisibleToUser` | 🟢 |
| `components/stake/missionary/guided-meeting/responsible-search-picker.tsx` | Seletor de responsáveis da ala | 🟢 |
