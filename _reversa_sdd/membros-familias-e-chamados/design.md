# Membros, Famílias e Chamados (`membros-familias-e-chamados`), Design Técnico

> Especificação técnica extraída do código legado (`commit 5e18644`).

## Interface

| Símbolo | Assinatura | Retorno | Observação |
|---------|-----------|---------|------------|
| `getMemberUnitAtDate` | `(member: Member, dateStr: string)` | `string` | Resolve `unitId` na data via `unitHistory` (`lib/services/unit-history.ts:41`) |
| `getMembersForUnitAtDate` | `(members: Member[], unitId: string, dateStr: string)` | `Member[]` | Filtra membros pertencentes à unidade na data (`lib/services/unit-history.ts:81`) |
| `recordMemberUnitTransfer` | `(member, newUnitId, effectiveDate, notes?)` | `Member` | Atualiza `unitId` e `unitHistory` (`lib/services/unit-history.ts:96`) |
| `handleMemberCallingsOnTransfer` | `(memberId, oldUnitId, newUnitId)` | `void` | Libera/ajusta chamados ao transferir (`lib/services/unit-history.ts:194`) |
| `validateFamilySurname` | `(surname: string)` | `{ valid: boolean; error?: string }` | `lib/services/families.ts` |
| `sortFamilyMembers` | `(links, membersMap)` | `FamilyMemberLink[]` | Ordena `pai → mae → filho → outro` (`lib/services/families.ts`) |
| `syncCallingToLeadership` | `(unitId: string)` | `void` | Sincroniza `UnitCalling` → `UnitProfile.leadership` (`lib/services/callings.ts`) |

## Fluxo Principal
1. Membros são cadastrados em `DbData.members` vinculados a `unitId`, com `participatesInAttendance`, faixa etária/organização e opcionalmente `assignedGroupId`.
2. Famílias (`DbData.families`) associam `memberId`s por sobrenome e papel familiar (`pai`, `mae`, `filho`, `outro`).
3. Grupos vinculados (`DbData.groups`) compartilham o rol da unidade responsável e priorizam membros via `assignedGroupId` (`sortMembersForCallList`).
4. Chamados (`DbData.unitCallings`) mantêm sincronização bidirecional com `UnitProfile.leadership`.
5. Transferências registram intervalos `[startDate, endDate]` em `Member.unitHistory` preservando leituras retroativas.

## Fluxos Alternativos
- **Membro sem `unitHistory` explícito:** `getMemberUnitHistory` constrói entrada implícita com o `unitId` atual (`lib/services/unit-history.ts:16`).
- **Inativação de grupo vinculado:** grupo muda `status` para `'inactive'` com `inactivatedAt`, mantendo sessões e registros anteriores intactos.

## Dependências
- `persistencia-e-servicos`: leitura e escrita em `members`, `families`, `groups`, `unitCallings` e `unitProfiles`.

## Decisões de Design Identificadas

| Decisão | Evidência no código | Confiança |
|---------|---------------------|-----------|
| Grupos vinculados sem cadastro próprio de membros (ADR-002) | `lib/types.ts:29-33`, `_reversa_sdd/adrs/002-grupos-vinculados-sem-cadastro-proprio.md` | 🟢 |
| Histórico temporal `MemberUnitHistoryEntry[]` para estabilidade retroativa | `lib/services/unit-history.ts:16-95` | 🟢 |
| Sincronização bidirecional entre tabela de chamados e liderança do perfil | `lib/services/callings.ts` | 🟢 |

## Estado Interno
- Coleções `members`, `families`, `groups`, `unitCallings`, `unitProfiles` em `DbData` (`contagem_plus_data_v3`).

## Observabilidade
- Validações de grupo e sobrenome retornam objetos estruturados de erro para exibição na UI. 🟢

## Riscos e Lacunas
- 🟢 **Fonte única `UnitCalling` ↔ `UnitProfile.leadership` (decisão em `questions.md#pergunta-7`):** na modelagem relacional (`02.03`), `UnitCalling` será a única fonte de verdade para liderança, derivando `UnitProfile.leadership` para eliminar duplicidade.
- 🟢 **Transferência externa / saída sem unidade destino na Estaca (decisão em `questions.md#pergunta-7`):** o membro deve ser arquivado preservando integralmente seu histórico de `AttendanceRecord` sem exclusão física.
