# Indicadores e Dados (`indicadores-e-dados`)

> Especificação executável do módulo `indicadores-e-dados` extraída do código-fonte (commit `5e18644`).

## Visão Geral
Camada analítica pura responsável por calcular médias de frequência, consolidação sem dupla contagem entre unidade principal e grupos vinculados, retenção de novos membros por coorte, status temporal de atividade, qualidade dos registros e insights automatizados da Unidade e da Estaca.

## Responsabilidades
- Calcular presença física, fallback numérico e participação total em sessões concluídas (`lib/analytics/core.ts`).
- Consolidar frequência entre reunião principal e grupos vinculados com deduplicação nominal (`lib/analytics/consolidated-attendance.ts`).
- Agregar KPIs da unidade (`getUnitAnalytics`) e da estaca (`getStakeAnalytics`, `computeStakeAnalytics`).
- Calcular retenção por coorte de novos membros (`new-member-retention.ts`) e classificação de status temporal (`member-status.ts`).
- Gerar insights automatizados para painéis e exportações (`insights-engine.ts`).

## Regras de Negócio
- Apenas sessões concluídas (`isCompleted`, excluindo `no_meeting` e `not_recorded`) compõem os cálculos médios de presença e participação (`lib/analytics/core.ts:12-30`). 🟢
- `calculateConsolidatedAttendanceForDate` deduplica presença nominal entre a reunião principal e grupos vinculados na mesma data e emite `getAttendanceOverlapNotice` quando há sobreposição (ex.: 1º domingo) (`lib/analytics/consolidated-attendance.ts:118-428,749`). 🟢
- A janela de reuniões sacramentais para classificar atividade do membro é parametrizável por estaca via `StakeIndicatorSettings.activityMeetingsWindow`, com valor padrão `12` (`lib/types.ts:1250-1251`). 🟢
- `calculateMemberStatusAtDate` deriva o status (`amigo_da_igreja`, `novo_membro`, `membro`) na data de referência com base em `baptismDate` e `isFriendOfChurch` (`lib/analytics/member-status.ts`). 🟢
- As funções em `lib/analytics/*` operam como camada pura sobre arrays e configurações recebidos por parâmetro ou lidos de serviços puros (ADR-006), facilitando reuso idêntico entre UI, PDF e Excel (`_reversa_sdd/adrs/006-camada-analitica-pura-e-exportacao-em-duas-etapas.md`). 🟢

## Requisitos Funcionais

| ID | Requisito | Prioridade | Critério de Aceite |
|----|-----------|-----------|-------------------|
| RF-01 | Calcular métricas de presença física, visitantes e participação total excluindo `no_meeting` | Must | Sessões `no_meeting` não reduzem médias em `calculateAveragePresence` ou `calculateAverageParticipation` |
| RF-02 | Consolidar frequência da unidade + grupos vinculados sem contagem duplicada | Must | `calculateConsolidatedAttendanceForDate` conta cada membro no máximo uma vez por data |
| RF-03 | Calcular retenção de novos membros por coorte de batismo | Should | `calculateNewMemberRetention` e `getUnitNewMemberRetention` produzem taxas por coorte mensal |
| RF-04 | Gerar insights da Unidade e da Estaca de forma determinística | Should | `generateUnitInsights` e `generateStakeInsights` retornam alertas estruturados conforme limiares analíticos |

## Requisitos Não Funcionais

| Tipo | Requisito inferido | Evidência no código | Confiança |
|------|--------------------|---------------------|-----------|
| Manutenibilidade | Funções puras desacopladas da UI e compartilhadas com PDF/Excel | `lib/analytics/core.ts`, `lib/analytics/unit-metrics/index.ts`, `lib/analytics/stake-metrics.ts` | 🟢 |
| Testabilidade | Cobertura dedicada por `15` arquivos de teste em `lib/analytics/__tests__/` | `_reversa_sdd/inventory.md:38` | 🟢 |

> Inferido a partir do código. Validar limites de desempenho quando o histórico de sessões ultrapassar vários anos na migração.

## Critérios de Aceitação

```gherkin
Dado uma unidade com 4 domingos concluídos (média 80) e 1 domingo marcado como `no_meeting`
Quando `calculateAveragePresence` é executado para o período
Então a média calculada considera apenas os 4 domingos concluídos (80)

Dado um membro presente na reunião principal e também marcado em um grupo vinculado no mesmo domingo
Quando `calculateConsolidatedAttendanceForDate` consolida a data
Então o membro é contabilizado apenas 1 vez no total único e o aviso de sobreposição é detectado
```

## Prioridade (MoSCoW)

| Requisito | MoSCoW | Justificativa |
|-----------|--------|---------------|
| RF-01, RF-02 | Must | Núcleo decisório de painéis de Unidade, Estaca e relatórios oficiais |
| RF-03, RF-04 | Should | Apoio estratégico à retenção de novos conversos e leitura executiva |

> Prioridade inferida por frequência de chamada e posição na cadeia de dependências.

## Rastreabilidade de Código

| Arquivo | Função / Classe | Cobertura |
|---------|-----------------|-----------|
| `lib/analytics/core.ts` | `getCompletedSessions`, `getPhysicalPresentCount`, `getTotalParticipationCount`, `calculatePairContinuity` | 🟢 |
| `lib/analytics/consolidated-attendance.ts` | `calculateConsolidatedAttendanceForDate`, `getSessionNominalAttributions`, `getAttendanceOverlapNotice` | 🟢 |
| `lib/analytics/unit-metrics/index.ts` | `getUnitAnalytics`, `getParticipationSummary`, `getEvolutionChartData` | 🟢 |
| `lib/analytics/stake-metrics.ts` | `computeStakeAnalytics`, `getStakeAnalytics` | 🟢 |
| `lib/analytics/new-member-retention.ts` | `calculateNewMemberRetention`, `getUnitNewMemberRetention` | 🟢 |
| `lib/analytics/insights-engine.ts` | `generateUnitInsights`, `generateStakeInsights` | 🟢 |
