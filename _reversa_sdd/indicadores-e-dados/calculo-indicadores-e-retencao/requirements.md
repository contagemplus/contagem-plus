# Cálculo de Indicadores e Retenção (`indicadores-e-dados/calculo-indicadores-e-retencao`)

> Caso de uso aninhado de `indicadores-e-dados` (`granularity = hybrid`).

## Visão Geral
Detalha os cálculos de consolidação de presença semanal, retenção de novos membros por coortes mensais de batismo e classificação temporal de atividade com base na janela configurável da Estaca.

## Responsabilidades
- Deduplicar presenças nominais entre reunião principal e grupos vinculados por data (`calculateConsolidatedAttendanceForDate`).
- Apurar continuidade entre pares consecutivos de domingos (`calculatePairContinuity`).
- Classificar elegibilidade e atividade na janela `StakeIndicatorSettings.activityMeetingsWindow`.
- Calcular taxas de retenção por coorte (`calculateNewMemberRetention`) e resumos por unidade para a Estaca.

## Regras de Negócio
- `getSessionNominalAttributions` e `getMemberNominalAttribution` atribuem presença nominal evitando contagem dupla quando um membro aparece na reunião principal e em grupo vinculado na mesma data (`lib/analytics/consolidated-attendance.ts:626-748`). 🟢
- `calculatePairContinuity` mede retenção/continuidade entre domingos pareados consecutivos (`lib/analytics/core.ts:291`). 🟢
- `getMemberBaptismDate` e `resolveRetentionPeriod` delimitam coortes de novos membros a partir de `baptismDate` (`lib/analytics/new-member-retention.ts:172-248`). 🟢
- `activityMeetingsWindow` assume `12` domingos quando não customizado na Estaca (`lib/types.ts:1250-1251`). 🟢

## Requisitos Funcionais

| ID | Requisito | Prioridade | Critério de Aceite |
|----|-----------|-----------|-------------------|
| RF-01 | Deduplicar presença consolidada de unidade + grupos por domingo | Must | Total consolidado nunca supera soma única de presentes + visitantes válidos |
| RF-02 | Calcular continuidade domingo-a-domingo (`getFlowPairs` / `calculatePairContinuity`) | Should | Pares consecutivos identificam presentes mantidos, retornantes e ausentes |
| RF-03 | Apurar coortes de retenção de novos membros | Should | `formatCohortLabels` e `calculateNewMemberRetention` agrupam corretamente por mês de batismo |

## Requisitos Não Funcionais

| Tipo | Requisito inferido | Evidência no código | Confiança |
|------|--------------------|---------------------|-----------|
| Determinismo | Cálculos puramente funcionais sem dependência de relógio implícito quando data de referência é fornecida | `lib/analytics/new-member-retention.ts:205-255` | 🟢 |

> Inferido a partir do código. Validar arredondamentos percentuais nos relatórios PDF/Excel.

## Critérios de Aceitação

```gherkin
Dado 2 domingos consecutivos com lista nominal preenchida
Quando `calculatePairContinuity` avalia o par
Então contabiliza corretamente quantos presentes no domingo 1 retornaram no domingo 2

Dado novos membros batizados no mesmo mês de referência
Quando `calculateNewMemberRetention` processa a coorte
Então a coorte exibe rótulo mensal consistente e percentual de frequência nas reuniões do período
```

## Prioridade (MoSCoW)

| Requisito | MoSCoW | Justificativa |
|-----------|--------|---------------|
| RF-01 | Must | Evita distorção de presença quando há grupos vinculados |
| RF-02, RF-03 | Should | Indicadores analíticos centrais do painel `dados` |

> Prioridade inferida por frequência de chamada e posição na cadeia de dependências.

## Rastreabilidade de Código

| Arquivo | Função / Classe | Cobertura |
|---------|-----------------|-----------|
| `lib/analytics/consolidated-attendance.ts` | `calculateConsolidatedAttendanceForDate`, `getConsolidatedPeriodResults`, `getSessionNominalAttributions` | 🟢 |
| `lib/analytics/core.ts` | `calculatePairContinuity`, `calculateOrgAverages`, `classifyParticipation` | 🟢 |
| `lib/analytics/new-member-retention.ts` | `calculateNewMemberRetention`, `getUnitNewMemberRetention`, `formatStakeUnitRetentionSummary` | 🟢 |
