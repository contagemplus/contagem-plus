# Reorganização Atômica e Contas (`gestao-unidades-e-contas/reorganizacao-atomica-e-contas`), Tarefas de Implementação

> Tarefas extraídas para auditoria e migração transacional.

## Pré-requisitos
- [ ] `gestao-unidades-e-contas` base disponível.

## Tarefas

- [ ] T-01, Preservar verificações de integridade familiar/conta e execução atômica em `unit-reorganization.ts`
  - Origem no legado: `lib/services/unit-reorganization.ts:30-504`
  - Critério de pronto: Nenhuma transferência parcial ocorre em falha ou conflito OCC.
  - Confiança: 🟢

- [ ] T-02, Preservar ciclo de vida de contas, convites (2h) e redefinição de senha (30min)
  - Origem no legado: `lib/services/account-management.ts:36-1045`
  - Critério de pronto: Todos os estados (`Pendente`, `Utilizado`, `Expirado`, `Cancelado`) funcionam conforme testes.
  - Confiança: 🟢

## Tarefas de Teste

- [ ] TT-01, Testar rollback completo em `CONCURRENCY_CONFLICT` durante `executeUnitReorganization` (ver `requirements.md`, Critérios de Aceitação)
- [ ] TT-02, Testar expiração exata de convite (2h) e token de reset (30min)

## Tarefas de Migração de Dados

- [ ] TM-01, Implementar RPC transacional no Supabase Postgres para `executeUnitReorganization` (`02.07`) e migrar contas/convites para Supabase Auth (`02.04`)

## Ordem Sugerida
1. `T-01` → `T-02` → `TM-01`.

## Lacunas Pendentes (🔴)
- Nenhuma lacuna crítica adicional além da substituição de `hashPassword` na Fase `02.04`.
