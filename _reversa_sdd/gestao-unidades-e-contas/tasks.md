# Gestão de Unidades e Contas (`gestao-unidades-e-contas`), Tarefas de Implementação

> Tarefas extraídas para auditoria (`01.03`), refatoração (`01.04`) e migração (`02.03`/`02.04`/`02.07`).

## Pré-requisitos
- [ ] `persistencia-e-servicos`, `membros-familias-e-chamados` e `auth-e-acesso` disponíveis.

## Tarefas

- [ ] T-01, Preservar gestão de unidades, grupos vinculados e `graduateGroupToBranch`
  - Origem no legado: `lib/services/stake-management.ts:90-450`
  - Critério de pronto: CRUD de unidades/grupos e promoção para ramo preservam histórico e chamados.
  - Confiança: 🟢

- [ ] T-02, Preservar validações e execução atômica de reorganização (`unit-reorganization.ts`)
  - Origem no legado: `lib/services/unit-reorganization.ts:30-504`
  - Critério de pronto: Conflitos de família/conta são detectados e transações revertem em `CONCURRENCY_CONFLICT`.
  - Confiança: 🟢

- [ ] T-03, Preservar regras de criação/ativação/reset de contas (`account-management.ts`)
  - Origem no legado: `lib/services/account-management.ts:36-1045`
  - Critério de pronto: Formato de username, unicidade e expiração 2h/30min funcionam conforme testes.
  - Confiança: 🟢

## Tarefas de Teste

- [ ] TT-01, Testar reorganização atômica com e sem bloqueios de família/conta (ver `requirements.md`, Critérios de Aceitação)
- [ ] TT-02, Testar expiração de `UserInvite` (2h) e `PasswordResetToken` (30min) e bloqueio de segunda conta ativa para o mesmo membro

## Tarefas de Migração de Dados

- [ ] TM-01, Substituir `hashPassword` e fluxo de convite/reset client-side por Supabase Auth Admin / Edge Functions (`02.04`)
- [ ] TM-02, Migrar `executeUnitReorganization` para função transacional PL/pgSQL (RPC) no Postgres com idempotência (`02.07`)

## Ordem Sugerida
1. `T-01` → `T-02` → `T-03` → `TM-01`/`TM-02`.

## Lacunas Pendentes (🔴)
- Definir mecanismo oficial de entrega de convites/reset de senha na Fase `02` (e-mail via Supabase Auth ou link seguro emitido pelo admin).
