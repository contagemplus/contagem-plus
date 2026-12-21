# Indicadores e Dados (`indicadores-e-dados`), Design Técnico

> Especificação técnica extraída do código legado (`commit 5e18644`).

## Interface

| Símbolo | Assinatura | Retorno | Observação |
|---------|-----------|---------|------------|
| `getCompletedSessions` | `(sessions: AttendanceSession[])` | `AttendanceSession[]` | Filtra apenas sessões válidas (`lib/analytics/core.ts:30`) |
| `getTotalParticipationCount` | `(session, sessionRecords, members?)` | `number` | Soma presença física, online e visitantes (`lib/analytics/core.ts:81`) |
| `calculateConsolidatedAttendanceForDate` | `(...)` | `ConsolidatedDateResult` | Deduplica unidade + grupos (`lib/analytics/consolidated-attendance.ts:118`) |
| `getUnitAnalytics` | `(...)` | `UnitAnalytics` | Painel analítico da unidade (`lib/analytics/unit-metrics/index.ts:703`) |
| `getStakeAnalytics` | `(...)` | `StakeAnalytics` | Painel analítico da estaca (`lib/analytics/stake-metrics.ts:1716`) |
| `calculateNewMemberRetention` | `(...)` | `RetentionResult` | Coortes de novos membros (`lib/analytics/new-member-retention.ts:249`) |
| `generateUnitInsights` | `(input: UnitInsightsInput)` | `AnalyticalInsight[]` | Insights da unidade (`lib/analytics/insights-engine.ts:50`) |

## Fluxo Principal
1. As telas `/unidade/dashboard`, `/unidade/dados`, `/estaca/dashboard`, `/estaca/dados` e os preparadores de exportação (`lib/export/reports/*`) chamam `getUnitAnalytics` ou `getStakeAnalytics`.
2. O motor filtra sessões elegíveis via `getCompletedSessions`, resolve pertencimento histórico de membros (`unit-history.ts`) e consolida datas com grupos vinculados via `calculateConsolidatedAttendanceForDate`.
3. `member-status.ts` e `new-member-retention.ts` classificam membros ativos, visitantes e coortes de batismo utilizando `activityMeetingsWindow`.
4. `insights-engine.ts` sintetiza achados e recomendações sem mutar o banco.

## Fluxos Alternativos
- **Sessão apenas numérica (sem chamada nominal):** `getNumericOnlyPhysicalFallback` (`lib/analytics/core.ts:34`) supre a contagem física sem exigir `AttendanceRecord[]`.
- **Diferença manual vs nominal:** `calculateManualDifference` (`lib/analytics/core.ts:286`) aponta divergência quando contagem total informada difere dos presentes marcados.

## Dependências
- `persistencia-e-servicos` (`AttendanceSession`, `AttendanceRecord`, `StakeIndicatorSettings`).
- `frequencia-visitantes-e-rascunhos` (`getPastSundaysInRange`).
- `membros-familias-e-chamados` (`getMembersForUnitAtDate`, `Member`).

## Decisões de Design Identificadas

| Decisão | Evidência no código | Confiança |
|---------|---------------------|-----------|
| Camada analítica pura reutilizada entre UI e exportadores (ADR-006) | `lib/analytics/*.ts`, `_reversa_sdd/adrs/006-camada-analitica-pura-e-exportacao-em-duas-etapas.md` | 🟢 |
| Alias `calculateUniqueAttendanceForDate` preservando compatibilidade | `lib/analytics/consolidated-attendance.ts:428` | 🟢 |

## Estado Interno
- Sem estado mutável próprio; consome snapshots de `DbData` e `SacramentalMeetingRecord` (para `sacramental-indicators.ts`).

## Observabilidade
- `getAttendanceOverlapNotice` e `attendance-quality.ts` expõem métricas explícitas de qualidade e sobreposição de dados. 🟢

## Riscos e Lacunas
- 🟡 **Custo computacional no cliente em grandes volumes:** recomputar `computeStakeAnalytics` sobre milhares de registros em cada renderização pode exigir memoização ou views/RPCs agregadas no Postgres na Fase `03.04`.
