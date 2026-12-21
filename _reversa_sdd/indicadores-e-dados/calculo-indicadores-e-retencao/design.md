# Cálculo de Indicadores e Retenção (`indicadores-e-dados/calculo-indicadores-e-retencao`), Design Técnico

> Especificação técnica extraída do código legado (`commit 5e18644`).

## Interface

| Símbolo | Assinatura | Retorno | Observação |
|---------|-----------|---------|------------|
| `getConsolidatedPeriodResults` | `(...)` | `ConsolidatedDateResult[]` | Série consolidada no período (`lib/analytics/consolidated-attendance.ts:434`) |
| `calculateMeetingBreakdown` | `(...)` | `MeetingBreakdown` | Quebra entre reunião principal e grupos (`lib/analytics/consolidated-attendance.ts:477`) |
| `calculatePairContinuity` | `(...)` | `PairContinuityResult` | Fluxo entre domingos consecutivos (`lib/analytics/core.ts:291`) |
| `getUnitNewMemberRetention` | `(...)` | `UnitRetentionResult` | Retenção da unidade (`lib/analytics/new-member-retention.ts:580`) |

## Fluxo Principal
1. Recebe período (`startDate`, `endDate`), `sessions`, `records`, `members`, `groups` e `activityMeetingsWindow`.
2. Para cada domingo no intervalo, `calculateConsolidatedAttendanceForDate` agrupa sessões da unidade principal e grupos ativos/históricos, deduplicando `memberId`s presentes.
3. `calculatePairContinuity` compara pares adjacentes de sessões concluídas.
4. `calculateNewMemberRetention` agrupa membros com `baptismDate` por coorte `YYYY-MM` e calcula engajamento após o batismo.

## Fluxos Alternativos
- **Sem novos membros no período:** retorna estrutura de retenção vazia sem dividir por zero.
- **Grupo vinculado inativado durante o período:** sessões anteriores permanecem no breakdown histórico.

## Dependências
- `indicadores-e-dados` (`core.ts`, `member-status.ts`).
- `membros-familias-e-chamados` (`unit-history.ts`).

## Decisões de Design Identificadas

| Decisão | Evidência no código | Confiança |
|---------|---------------------|-----------|
| Deduplicação por `memberId` na consolidação diária em vez de soma cega de sessões | `lib/analytics/consolidated-attendance.ts:118-428` | 🟢 |

## Estado Interno
- Nenhum (funções puras).

## Observabilidade
- `getAttendanceOverlapNotice` sinaliza visualmente quando houve presença compartilhada entre principal e grupo. 🟢

## Riscos e Lacunas
- 🟡 **Diferença de visitantes entre reuniões no mesmo domingo:** visitantes anônimos (`visitorsCount`) não possuem ID para deduplicação nominal entre principal e grupo.
