# Gestão de Membros, Famílias e Histórico (`membros-familias-e-chamados/gestao-membros-familias-e-historico`), Design Técnico

> Especificação técnica extraída do código legado (`commit 5e18644`).

## Interface

| Símbolo | Assinatura | Retorno | Observação |
|---------|-----------|---------|------------|
| `normalizeDateOnly` | `(dateStr?: string \| null)` | `string` | Extrai `YYYY-MM-DD` (`lib/services/unit-history.ts:6`) |
| `getMemberUnitHistory` | `(member: Member)` | `MemberUnitHistoryEntry[]` | Retorna histórico ou fallback do `unitId` atual (`lib/services/unit-history.ts:16`) |
| `recordMemberUnitTransfer` | `(member: Member, newUnitId: string, effectiveDate: string, notes?: string)` | `Member` | Encerra entrada aberta e abre nova entrada (`lib/services/unit-history.ts:96`) |
| `sortMembersForCallList` | `(members: Member[], groupId?: string)` | `Member[]` | Prioriza `assignedGroupId` (`lib/services/groups.ts`) |

## Fluxo Principal
1. Ao consultar a lista de chamada de uma data `D`, o sistema chama `getMembersForUnitAtDate(members, unitId, D)`.
2. Para grupos vinculados, `sortMembersForCallList` coloca membros com `assignedGroupId === groupId` no topo mantendo ordenação alfabética.
3. Em transferência (manual ou via reorganização), `recordMemberUnitTransfer` fecha `endDate` da entrada vigente em `unitHistory`, cria nova entrada com `startDate = effectiveDate` e atualiza `member.unitId`.
4. `handleMemberCallingsOnTransfer` atualiza chamados ligados ao membro transferido.

## Fluxos Alternativos
- **Membro retorna para unidade anterior:** adiciona nova entrada em `unitHistory`, permitindo múltiplos intervalos para o mesmo `unitId` (`getMemberUnitPeriodsSummary`, `lib/services/unit-history.ts:165`).

## Dependências
- `persistencia-e-servicos` (`Member`, `UnitFamily`, `UnitGroup`, `UnitCalling`).

## Decisões de Design Identificadas

| Decisão | Evidência no código | Confiança |
|---------|---------------------|-----------|
| Fallback implícito de `unitHistory` para manter compatibilidade com registros sem array histórico | `lib/services/unit-history.ts:16-40` | 🟢 |

## Estado Interno
- Array `unitHistory` dentro de cada `Member` e coleções `families`, `groups`, `unitCallings` em `DbData`.

## Observabilidade
- Sem logs dedicados; alterações de transferência geram entradas auditáveis em `unitHistory` e `UnitReorganizationMemberSnapshot`. 🟢

## Riscos e Lacunas
- 🟡 **Sobreposição de datas em edições manuais de `unitHistory`:** validar se há proteção de interface contra intervalos invertidos (`endDate < startDate`) durante `01.03` (Bug Hunter).
