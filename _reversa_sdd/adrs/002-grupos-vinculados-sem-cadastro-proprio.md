# ADR-002 — Grupos Vinculados (`UnitGroup`) sem Cadastro Próprio de Membros

- **Status:** Implementado | **Confiança:** 🟢 CONFIRMADO
- **Evidências:** `lib/types.ts:26-57,148,199-200`, `lib/services/groups.ts`, `lib/attendance-utils.ts:34-41`

## Contexto
Anteriormente existiam unidades do tipo `'grupo'` com cadastro isolado, dificultando a visão consolidada da unidade responsável e gerando duplicação ou perda de histórico quando um grupo era encerrado ou graduado a ramo.

## Decisão
Modelar grupos dependentes como `UnitGroup` vinculados a `responsibleUnitId`, mantendo todos os membros no cadastro da unidade responsável (`assignedGroupId` opcional), isolando sessões de frequência pelo campo opcional `AttendanceSession.groupId`, unificando a reunião no 1º domingo do mês e preservando o grupo inativado (`status: 'inactive'`) para leitura histórica.

## Consequências
- **Positivas:** Elimina duplicação de cadastro nominal, simplifica graduação para ramo (`graduateGroupToBranch`) e preserva indicadores históricos.
- **Negativas:** Exige deduplicação e regra explícita de sobreposição (`consolidated-attendance.ts`) entre reunião principal e grupos.
