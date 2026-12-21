# Membros, Famílias e Chamados (`membros-familias-e-chamados`), Tarefas de Implementação

> Tarefas extraídas para refatoração (`01.04`) e modelagem Postgres (`02.03`).

## Pré-requisitos
- [ ] `persistencia-e-servicos` disponível.

## Tarefas

- [ ] T-01, Preservar resolução temporal de unidades (`unit-history.ts`) e liberação de chamados em transferências
  - Origem no legado: `lib/services/unit-history.ts:6-220`
  - Critério de pronto: Consultas em datas passadas retornam exatamente o rol histórico correto do membro.
  - Confiança: 🟢

- [ ] T-02, Preservar serviço de famílias (`families.ts`) e grupos vinculados (`groups.ts`)
  - Origem no legado: `lib/services/families.ts`, `lib/services/groups.ts`
  - Critério de pronto: Ordenação familiar, validação de sobrenome e ordenação de chamada com prioridade de grupo funcionam conforme testes.
  - Confiança: 🟢

- [ ] T-03, Preservar sincronização de chamados (`callings.ts`) e utilitários de formatação/busca
  - Origem no legado: `lib/services/callings.ts`, `lib/utils/member-search.ts`, `lib/utils/name-formatting.ts`, `lib/utils/phone.ts`
  - Critério de pronto: Títulos adaptados por gênero e busca acento-insensível operam sem regressão.
  - Confiança: 🟢

## Tarefas de Teste

- [ ] TT-01, Testar `getMemberUnitAtDate` antes e depois de uma transferência (ver `requirements.md`, Critérios de Aceitação)
- [ ] TT-02, Testar inativação de grupo vinculado garantindo preservação de sessões passadas

## Tarefas de Migração de Dados

- [ ] TM-01, Normalizar `member_unit_history`, `unit_families`, `family_members`, `unit_groups` e `unit_callings` no Postgres (`02.03`) eliminando duplicação de `UnitProfile.leadership` quando viável

## Ordem Sugerida
1. `T-01` → `T-02` → `T-03`.

## Lacunas Pendentes (🔴)
- Nenhuma lacuna crítica bloqueante identificada neste módulo (apenas decisão arquitetural sobre fonte única de chamados na Fase `02`).
