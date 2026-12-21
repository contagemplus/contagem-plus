# Cálculo de Indicadores e Retenção (`indicadores-e-dados/calculo-indicadores-e-retencao`), Tarefas de Implementação

> Tarefas extraídas para verificação e otimização.

## Pré-requisitos
- [ ] `indicadores-e-dados` base disponível.

## Tarefas

- [ ] T-01, Preservar consolidação diária deduplicada e breakdown por reunião
  - Origem no legado: `lib/analytics/consolidated-attendance.ts:118-755`
  - Critério de pronto: Testes existentes em `lib/analytics/__tests__/` passam sem regressão numérica.
  - Confiança: 🟢

- [ ] T-02, Preservar motor de coortes de retenção de novos membros
  - Origem no legado: `lib/analytics/new-member-retention.ts:172-655`
  - Critério de pronto: Coortes vazias e coortes com múltiplas reuniões produzem percentuais exatos.
  - Confiança: 🟢

## Tarefas de Teste

- [ ] TT-01, Testar `calculatePairContinuity` e `calculateConsolidatedAttendanceForDate` com sobreposição (ver `requirements.md`, Critérios de Aceitação)
- [ ] TT-02, Testar `calculateNewMemberRetention` com janela sem novos batismos (sem `NaN` ou divisão por zero)

## Tarefas de Migração de Dados

- [ ] TM-01, Revalidar métricas após migração de `AttendanceSession` e `Member.baptismDate` para Postgres (`02.05` / `03.01`)

## Ordem Sugerida
1. `T-01` → `T-02`.

## Lacunas Pendentes (🔴)
- Nenhuma lacuna crítica pendente.
