# Reorganização Atômica e Contas (`gestao-unidades-e-contas/reorganizacao-atomica-e-contas`), Design Técnico

> Especificação técnica extraída do código legado (`commit 5e18644`).

## Interface

| Símbolo | Assinatura | Retorno | Observação |
|---------|-----------|---------|------------|
| `saveReorganizationDraft` | `(input: SaveReorganizationDraftInput)` | `UnitReorganization` | `lib/services/unit-reorganization.ts:179` |
| `discardReorganizationDraft` | `(draftId: string)` | `void` | `lib/services/unit-reorganization.ts:212` |
| `executeUnitReorganization` | `(...)` | `UnitReorganization` | Transacional (`lib/services/unit-reorganization.ts:256`) |
| `generateSuggestedUsername` | `(fullName: string)` | `string` | `lib/services/account-management.ts:48` |

## Fluxo Principal
1. Usuário salva rascunho de reorganização (`saveReorganizationDraft`) com `sourceUnitIds`, `destinationUnitId`, `effectiveDate` e `selectedMemberIds`.
2. Sistema executa `detectReorganizationFamilyIssues` e `detectReorganizationAccountIssues`.
3. Sem bloqueios `blocks_execution`, `executeUnitReorganization` adquire `contagem_plus_reorg_lock`, abre `db.beginTransaction()`, atualiza membros (`unitHistory`), famílias, chamados e salva `UnitReorganization` como `'completed'`, finalizando com `db.commitTransaction()` e liberando o lock em `finally`.
4. No fluxo de contas, `createPendingAccount` cria conta `'pending'` + `UserInvite` (2h) e `/convite/[token]` ativa para `'active'`.

## Fluxos Alternativos
- **Conflito OCC durante reorganização:** `commitTransaction()` executa rollback e propaga `CONCURRENCY_CONFLICT`; lock é liberado no `finally`.
- **Reativação de conta inativa:** `findInactiveAccountByMemberId` permite reutilizar conta anterior do membro sem violar unicidade.

## Dependências
- `gestao-unidades-e-contas`, `persistencia-e-servicos`, `membros-familias-e-chamados`.

## Decisões de Design Identificadas

| Decisão | Evidência no código | Confiança |
|---------|---------------------|-----------|
| Snapshot explícito `transferredMembersSnapshot` salvo no documento de reorganização | `lib/types.ts:1162-1180`, `lib/services/unit-reorganization.ts:256-504` | 🟢 |

## Estado Interno
- `unitReorganizations`, `userAccounts`, `userInvites`, `passwordResetTokens` em `DbData` + `LocalStorage['contagem_plus_reorg_lock']`.

## Observabilidade
- Issues estruturados com status/severidade (`blocks_execution`) antes da execução. 🟢

## Riscos e Lacunas
- 🔴 **Autenticação client-side e tokens locais:** exigem substituição integral na Fase `02.04`.
- 🟢 **Execução simultânea de reorganização em abas protegida com TTL:** `contagem_plus_reorg_lock` possui expiração automática de `5` minutos (`lib/services/unit-reorganization.ts:307-325`) combinada com OCC em `LocalStorageDB`.
