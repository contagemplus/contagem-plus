# Autenticação e Acesso (`auth-e-acesso`)

> Especificação executável do módulo `auth-e-acesso` extraída do código-fonte (commit `5e18644`).

## Visão Geral
Gerencia a sessão local do usuário no navegador, o controle de acesso baseado em papéis (`estaca` vs `unidade`), permissões granulares por módulos/cards, escopo operacional restrito (`missionary_coordination`) e alternância de contexto entre a Estaca e suas Unidades.

## Responsabilidades
- Hidratar e validar a sessão ativa a partir de `LocalStorage` (`auth_user`) via `AuthProvider`.
- Validar políticas base (`Policies`) e permissões granulares por card (`conselho` e `gestao`) e escopo da unidade (`unitAccessScope`).
- Redirecionar usuários para a rota inicial apropriada conforme papel e escopo (`getHomePathForUser`).
- Permitir que usuários da Estaca visitem unidades em contexto delegado mantendo retorno seguro (`contagem_stake_user`).
- Emitir sessão administrativa assinada (`cf_admin_session`) para operações administrativas da API de formulários de conferência.

## Regras de Negócio
- Usuários com `status === 'inactive'` em `userAccounts` são desconectados automaticamente na hidratação do `AuthProvider` (`components/auth-provider.tsx:36-38`). 🟢
- Contas `estaca` têm `Policies.canManageStake`, `canExecuteUnitReorganization`, `canManageGuide`, `canManageSumo`, `canViewStakeReports` e `canManageConferences` habilitadas no nível base (`lib/auth/permissions.ts:18-60`), refinadas por `getEffectivePermissionsForUser` (`lib/services/account-permissions.ts`). 🟢
- Contas da Presidência/Secretário da Estaca iniciam com `accessMode: 'geral'`; Sumo Conselho e Unidade iniciam com `accessMode: 'restrito'` (`_reversa_sdd/permissions.md:15`). 🟢
- Contas `'unidade'` sempre retornam aos padrões restritos em `resolveAccountPermissions` e, quando têm `unitAccessScope === 'missionary_coordination'`, têm home fixa em `/unidade/membros/missao` e acesso bloqueado fora das rotas permitidas por `isAllowedPathForMissionaryOnlyUser`. 🟢
- A troca de contexto Estaca → Unidade salva o usuário original em `contagem_stake_user` e `memoryStakeUser` e força reload completo da página para limpar estado em memória (`lib/services/access-switching.ts:274-335`). 🟢
- A verificação de senha atual em modo `LocalStorage` usa simulação determinística client-side (`hashPassword` / `verifyUserPassword`), inadequada para produção sem Supabase Auth. 🟢
- A emissão de cookie `cf_admin_session` em `POST /api/conference-forms/session` confia em `{ userId, role }` enviados pelo cliente sem verificação contra banco server-side enquanto usuários residirem apenas no `LocalStorage` (`app/api/conference-forms/session/route.ts:15-31`). 🔴

## Requisitos Funcionais

| ID | Requisito | Prioridade | Critério de Aceite |
|----|-----------|-----------|-------------------|
| RF-01 | Hidratar sessão local em `AuthProvider` e invalidar contas inativas | Must | Ao carregar com conta `inactive` em `auth_user`, o estado de usuário torna-se `null` e a chave é limpa |
| RF-02 | Aplicar matriz de permissões granulares por área, módulo/card e escopo | Must | `canAccessStakeModuleCard`, `canEditStakeModuleCard`, `canAccessGestaoModule` e `isMissionaryCoordinationOnlyUser` retornam permissões compatíveis com `UserAccountPermissions` |
| RF-03 | Direcionar usuário autenticado para sua home correta e proteger rotas restritas | Must | `getHomePathForUser` direciona `missionary_coordination` para `/unidade/membros/missao`, `unidade` padrão para `/unidade/dashboard` e `estaca` para `/estaca/*` |
| RF-04 | Permitir visita da Estaca à Unidade e retorno à Estaca | Should | `switchActiveUnit` grava `contagem_stake_user` e atualiza `auth_user` com `unitId` alvo; `switchActiveToStake` restaura o usuário original |
| RF-05 | Sincronizar sessão administrativa para formulários de conferência | Should | Quando `role === 'estaca'`, `ensureConferenceAdminSession` obtém o cookie `cf_admin_session` via `/api/conference-forms/session` |

## Requisitos Não Funcionais

| Tipo | Requisito inferido | Evidência no código | Confiança |
|------|--------------------|---------------------|-----------|
| Segurança | Remoção automática de sessão inativa e escopo restrito por rota | `components/auth-provider.tsx:36-38`, `lib/services/account-permissions.ts:876-900` | 🟢 |
| Segurança | Cookie administrativo `httpOnly`, `sameSite: lax` e validação `sec-fetch-site` | `app/api/conference-forms/session/route.ts:8-40` | 🟢 |
| Segurança | Ausência de autenticação server-side real de senha/usuário (dívida para Fase `02`) | `lib/services/account-management.ts:374-375`, `app/api/conference-forms/session/route.ts:15-31` | 🔴 |

> Inferido a partir do código. Validar políticas de sessão e expiração com a equipe antes da Fase `02`.

## Critérios de Aceitação

```gherkin
Dado um usuário autenticado em `auth_user` cuja conta foi alterada para `status = "inactive"`
Quando a aplicação inicializa o `AuthProvider`
Então a sessão local é removida e o usuário é tratado como não autenticado

Dado um usuário da Estaca tentando visitar uma Unidade inexistente ou sem permissão
Quando `switchActiveUnit` é acionado com `unitId` inválido
Então a troca não persiste contexto inválido e mantém integridade da sessão original

Dado um usuário `'unidade'` com `unitAccessScope = "missionary_coordination"`
Quando solicita a rota inicial ou tenta acessar `/unidade/frequencia`
Então `getHomePathForUser` retorna `/unidade/membros/missao` e `isAllowedPathForMissionaryOnlyUser` bloqueia o acesso à frequência
```

## Prioridade (MoSCoW)

| Requisito | MoSCoW | Justificativa |
|-----------|--------|---------------|
| RF-01, RF-02, RF-03 | Must | Caminho crítico em todo o shell autenticado `(app)` e rotas de entrada |
| RF-04 | Should | Essencial para suporte da Estaca às unidades, com acesso direto da unidade como alternativa |
| RF-05 | Should | Necessário apenas para gestão de formulários públicos de conferência |

> Prioridade inferida por frequência de chamada e posição na cadeia de dependências.

## Rastreabilidade de Código

| Arquivo | Função / Classe | Cobertura |
|---------|-----------------|-----------|
| `lib/auth/permissions.ts` | `Policies` (`canManageStake`, `canViewUnit`, `canManageUnit`, etc.) | 🟢 |
| `lib/services/account-permissions.ts` | `getEffectivePermissionsForUser`, `getHomePathForUser`, `isAllowedPathForMissionaryOnlyUser` | 🟢 |
| `lib/services/access-switching.ts` | `getUserAccessSwitchInfo`, `switchActiveUnit`, `switchActiveToStake` | 🟢 |
| `components/auth-provider.tsx` | `AuthProvider`, `useAuth` | 🟢 |
| `app/login/page.tsx` | Fluxo de login e `contagem_last_login_unit` | 🟢 |
| `app/(app)/layout.tsx` | Guarda de rota autenticada e tema dinâmico | 🟢 |
