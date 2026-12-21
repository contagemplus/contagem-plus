# Gestão de Unidades e Contas (`gestao-unidades-e-contas`), Design Técnico

> Especificação técnica extraída do código legado (`commit 5e18644`).

## Interface

| Símbolo | Assinatura | Retorno | Observação |
|---------|-----------|---------|------------|
| `createUnit` / `inactivateUnit` | `(stakeId, ...)` | `Unit` | `lib/services/stake-management.ts:241,289` |
| `graduateGroupToBranch` | `(input: GraduateGroupToBranchInput)` | `Unit` | Promove grupo vinculado (`lib/services/stake-management.ts:365`) |
| `detectReorganizationFamilyIssues` | `(...)` | Issues de família | Alerta famílias divididas (`lib/services/unit-reorganization.ts:30`) |
| `detectReorganizationAccountIssues` | `(...)` | Issues de conta | Pode bloquear execução (`lib/services/unit-reorganization.ts:103`) |
| `executeUnitReorganization` | `(...)` | `UnitReorganization` | Execução atômica com lock + OCC (`lib/services/unit-reorganization.ts:256`) |
| `isValidUsernameFormat` | `(username: string)` | `boolean` | Regex `^[a-z0-9]+(\.[a-z0-9]+)*$` (`lib/services/account-management.ts:67`) |
| `isMemberAccountActive` | `(memberId: string)` | `boolean` | Garante 1 conta ativa/pendente por membro (`lib/services/account-management.ts:102`) |

## Fluxo Principal
1. Em `/estaca/gestao/unidades/*`, a presidência gerencia unidades, grupos vinculados e graduações de grupo para ramo.
2. Em `/estaca/gestao/contas/*`, cria contas pendentes (`createPendingAccount`) gerando `UserInvite` (TTL 2h), ou gera `PasswordResetToken` (TTL 30min) para recuperação de acesso.
3. Em reorganizações, o usuário cria rascunho (`saveReorganizationDraft`), resolve alertas de família/conta (`detectReorganizationFamilyIssues` / `detectReorganizationAccountIssues`) e executa `executeUnitReorganization`, que transfere membros, atualiza `unitHistory`, ajusta famílias e grava snapshot auditável dentro de `db.beginTransaction()` / `db.commitTransaction()`.

## Fluxos Alternativos
- **Transferência individual de membro com conta:** `evaluateMemberAccountsOnTransfer` e `handleMemberAccountTransfer` avaliam desativação/ajuste da conta vinculada.
- **Conflito de concorrência ou lock ativo:** `executeUnitReorganization` aborta sem deixar transferência parcial.

## Dependências
- `persistencia-e-servicos` (`DbData`, `beginTransaction`, `commitTransaction`, `rollbackTransaction`).
- `membros-familias-e-chamados` (`recordMemberUnitTransfer`, `handleMemberCallingsOnTransfer`, `UnitFamily`, `UnitGroup`).
- `auth-e-acesso` (`UserAccount`, `UserAccountPermissions`).

## Decisões de Design Identificadas

| Decisão | Evidência no código | Confiança |
|---------|---------------------|-----------|
| Lock em `LocalStorage` (`contagem_plus_reorg_lock`) somado a transação OCC na reorganização | `lib/services/unit-reorganization.ts:256-504` | 🟢 |
| Geração de token temporário local para convites (2h) e reset (30min) com link compartilhável | `lib/services/account-management.ts:228-950` | 🟢 |

## Estado Interno
- Coleções em `DbData`: `stakes`, `units`, `groups`, `unitProfiles`, `unitReorganizations`, `userAccounts`, `userInvites`, `passwordResetTokens`, `stakeIndicatorSettings`.
- `LocalStorage['contagem_plus_reorg_lock']`: lock temporário durante reorganização.
- `SessionStorage['contagem_unidades_confirmed']`: confirmação de acesso na gestão de unidades.

## Observabilidade
- Snapshot `transferredMembersSnapshot` em `UnitReorganization` fornece trilha auditável de quem foi transferido e em qual data. 🟢

## Riscos e Lacunas
- 🔴 **Segurança de credenciais locais:** `hashPassword` determinístico no cliente e tokens gravados em `LocalStorage` devem ser totalmente substituídos por Supabase Auth + e-mail/convite server-side na Fase `02.04`.
- 🟢 **Expiração de lock órfão confirmada (TTL de 5 min):** `lib/services/unit-reorganization.ts:307-325` verifica `ageMinutes < 5` para `contagem_plus_reorg_lock`, removendo automaticamente locks expirados (`>= 5` min) ou com JSON corrompido.
