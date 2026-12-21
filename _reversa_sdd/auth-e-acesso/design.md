# Autenticação e Acesso (`auth-e-acesso`), Design Técnico

> Especificação técnica extraída do código legado (`commit 5e18644`).

## Interface

| Símbolo | Assinatura | Retorno | Observação |
|---------|-----------|---------|------------|
| `Policies.canManageStake` | `(user?: User \| null)` | `boolean` | Verifica `user?.role === 'estaca'` (`lib/auth/permissions.ts:18`) |
| `Policies.canManageUnit` | `(user?: User \| null, targetUnitId?: string)` | `boolean` | Permite `estaca` ou `unidade` da mesma `unitId` (`lib/auth/permissions.ts:78`) |
| `getEffectivePermissionsForUser` | `(user: User \| null)` | `UserAccountPermissions` | Resolve modo, módulos e escopo (`lib/services/account-permissions.ts`) |
| `getHomePathForUser` | `(user: User \| null)` | `string` | Resolve rota inicial por papel e escopo (`lib/services/account-permissions.ts`) |
| `switchActiveUnit` | `(stakeUser: User, unitId: string)` | `User` | Salva `contagem_stake_user` e recarrega página (`lib/services/access-switching.ts:274`) |
| `switchActiveToStake` | `()` | `User \| null` | Restaura usuário original da Estaca (`lib/services/access-switching.ts:311`) |
| `useAuth` | `()` | `AuthContextType` | Contexto React de sessão, login e logout (`components/auth-provider.tsx`) |

## Fluxo Principal
1. `app/page.tsx` verifica o usuário em sessão e redireciona não autenticados para `/login` ou autenticados para `getHomePathForUser(user)`.
2. `AuthProvider` (`components/auth-provider.tsx:17`) lê `auth_user` do `LocalStorage`, consulta `db.getUserAccountByUsername(parsed.username)` e valida se a conta não está `inactive`.
3. Caso `parsed.role === 'estaca'`, `AuthProvider` chama `ensureConferenceAdminSession` (`POST /api/conference-forms/session`) para gravar o cookie `cf_admin_session`.
4. `app/(app)/layout.tsx` aplica verificação de acesso às rotas `/unidade/*` e `/estaca/*`, respeitando `isAllowedPathForMissionaryOnlyUser` quando o escopo for `missionary_coordination`.

## Fluxos Alternativos
- **Alternância Estaca → Unidade:** `switchActiveUnit` preserva `stakeUser` em `contagem_stake_user` e `memoryStakeUser`, grava novo `auth_user` com contexto da unidade e dispara reload (`window.location`).
- **Retorno Unidade → Estaca:** `switchActiveToStake` lê `contagem_stake_user`, restaura `auth_user` e força reload para limpar cache de componentes.
- **Ativação e recuperação local:** `/convite/[token]` e `/redefinir-senha/[token]` consomem tokens gerenciados por `lib/services/account-management.ts`.

## Dependências
- `persistencia-e-servicos` (`lib/storage.ts`): leitura de usuários, contas (`userAccounts`) e unidades.
- `gestao-unidades-e-contas` (`lib/services/account-management.ts`): validação de status de conta, login e hash local.
- `conferencias-e-formularios-publicos` (`app/api/conference-forms/session/route.ts`): emissão/remoção do cookie `cf_admin_session`.

## Decisões de Design Identificadas

| Decisão | Evidência no código | Confiança |
|---------|---------------------|-----------|
| Abstração de políticas em `Policies` preparada para migração Supabase | `lib/auth/permissions.ts:8` | 🟢 |
| Reload completo na troca de contexto Estaca ↔ Unidade para zerar estado em memória | `lib/services/access-switching.ts:300,330` | 🟢 |
| Cookie HMAC separado para APIs admin de conferência | `components/auth-provider.tsx`, `app/api/conference-forms/session/route.ts` | 🟢 |

## Estado Interno
- `LocalStorage['auth_user']`: objeto `User` ativo na sessão atual.
- `LocalStorage['contagem_stake_user']` + `memoryStakeUser`: backup da sessão original da Estaca durante visita a uma Unidade.
- `LocalStorage['contagem_last_login_unit']`: preferência de último username/unidade preenchido em `/login`.
- Cookie HTTP `cf_admin_session`: sessão administrativa assinada com validade de 12h.

## Observabilidade
- Sem telemetria remota; erros de sessão administrativa de conferência falham de forma silenciosa ou retornam HTTP `400`/`403` em `/api/conference-forms/session`. 🟡

## Riscos e Lacunas
- 🔴 **Autenticação client-side:** `auth_user` e `hashPassword` no navegador permitem inspeção/adulteração local e exigem migração obrigatória para Supabase Auth + RLS na Fase `02`.
- 🔴 **Confiança cega em `/api/conference-forms/session`:** o endpoint aceita `userId` e `role` declarados no payload JSON pelo cliente por ausência de tabela de usuários no servidor.
