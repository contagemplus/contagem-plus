# ADR-003 — Histórico Temporal de Unidades (`unitHistory`) e Snapshots em `AttendanceRecord`

- **Status:** Implementado | **Confiança:** 🟢 CONFIRMADO
- **Evidências:** `lib/types.ts:94-121,211-228`, `lib/services/unit-history.ts`

## Contexto
Quando um membro muda de unidade (ou tem organização/nome alterado), relatórios históricos de meses anteriores não podem perder precisão nem atribuir presenças passadas à unidade nova.

## Decisão
Armazenar `MemberUnitHistoryEntry[]` (`unitId`, `startDate`, `endDate?`) em `Member`, `rosterSnapshot` em `AttendanceSession` e snapshots nominais/demográficos (`memberNameSnapshot`, `memberGenderSnapshot`, `memberAdultOrganizationSnapshot`, `attendanceGroupSnapshot`) em cada `AttendanceRecord`.

## Consequências
- **Positivas:** Indicadores históricos por unidade e organização permanecem auditáveis e imutáveis após transferências ou reorganizações.
- **Negativas:** Aumenta o volume serializado por registro de frequência em `LocalStorage`.
