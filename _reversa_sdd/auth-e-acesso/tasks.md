# Autenticação e Acesso (`auth-e-acesso`), Tarefas de Implementação

> Tarefas extraídas para preservação funcional na refatoração (`01.04`) e transição para Supabase Auth (`02.04`).

## Pré-requisitos
- [ ] Dependência `persistencia-e-servicos` disponível (`db.getUserAccountByUsername`, `db.getUnits`).
- [ ] Variável `CONFERENCE_FORMS_SECRET` (ou fallback `.data/.session-secret` em ambiente local) documentada para `cf_admin_session`.

## Tarefas

- [ ] T-01, Implementar/preservar `Policies` para autorização base `estaca` vs `unidade`
  - Origem no legado: `lib/auth/permissions.ts:11-83`
  - Critério de pronto: Todas as checagens de `canManageStake`, `canViewUnit` e `canManageUnit` cobrem os casos de `estaca` e `unidade` em testes unitários.
  - Confiança: 🟢

- [ ] T-02, Implementar resolução granular de permissões por módulo/card e escopo `missionary_coordination`
  - Origem no legado: `lib/services/account-permissions.ts:15-900`
  - Critério de pronto: `getEffectivePermissionsForUser`, `getHomePathForUser` e `isAllowedPathForMissionaryOnlyUser` retornam exatamente a matriz de `_reversa_sdd/permissions.md`.
  - Confiança: 🟢

- [ ] T-03, Implementar `AuthProvider` com hidratação de sessão, bloqueio de conta inativa e sync de `cf_admin_session`
  - Origem no legado: `components/auth-provider.tsx:15-125`
  - Critério de pronto: Contas `inactive` são desconectadas na carga inicial e contas `estaca` sincronizam cookie administrativo.
  - Confiança: 🟢

- [ ] T-04, Implementar troca de contexto Estaca ↔ Unidade com preservação de sessão original
  - Origem no legado: `lib/services/access-switching.ts:274-335`
  - Critério de pronto: Alternar para Unidade e voltar para Estaca restaura `auth_user` e limpa `contagem_stake_user`.
  - Confiança: 🟢

## Tarefas de Teste

- [ ] TT-01, Testar fluxo feliz de login, resolução de permissões gerais/restritas e navegação para home esperada (ver `requirements.md`, Critérios de Aceitação)
- [ ] TT-02, Testar rejeição/limpeza automática de sessão quando `UserAccount.status === 'inactive'`
- [ ] TT-03, Testar bloqueio de rotas fora de `/unidade/membros/missao*` para `unitAccessScope === 'missionary_coordination'`

## Tarefas de Migração de Dados

- [ ] TM-01, Substituir `auth_user` e `hashPassword` (`lib/services/account-management.ts:374-375`) por Supabase Auth + JWT claims de `stake_id`, `unit_id` e `unitAccessScope` na etapa `02.04`
- [ ] TM-02, Substituir emissão client-trusted de `/api/conference-forms/session` por verificação de sessão JWT server-side

## Ordem Sugerida
1. `T-01` e `T-02` (contratos puros de autorização, sem acoplamento DOM).
2. `T-03` e `T-04` (estado de sessão e troca de contexto no navegador).

## Lacunas Pendentes (🔴)
- Incluir opção explícita na tela de login para o usuário escolher se deseja permanecer conectado ou não no dispositivo durante a migração para Supabase Auth (`02.04`) — confirmado em `questions.md#pergunta-4`. 🟢
- Eliminar a confiança no payload `{ userId, role }` em `POST /api/conference-forms/session` assim que existir fonte server-side de contas (`02.04`). 🔴
