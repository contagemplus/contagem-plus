# Atas Sacramentais (`atas-sacramentais`), Tarefas de Implementação

> Tarefas extraídas para refatoração (`01.04`), integridade local (`01.10`) e migração (`02.03`/`02.05`).

## Pré-requisitos
- [ ] `membros-familias-e-chamados` e `exportacoes-pdf-excel` disponíveis.

## Tarefas

- [ ] T-01, Preservar `SacramentalMinutesService` com filtro por `unitId` e `groupId` e evento DOM
  - Origem no legado: `lib/services/sacramental-minutes.ts:15-486`
  - Critério de pronto: Operações de leitura, gravação, exclusão e filtragem principal vs grupo passam em testes automatizados.
  - Confiança: 🟢

- [ ] T-02, Preservar `WelcomeMemberTemplatesService` e integração com `OFFICIAL_HYMNS`
  - Origem no legado: `lib/services/sacramental-minutes.ts:488-529`, `lib/data/hymns.ts`
  - Critério de pronto: Defaults e overrides por unidade são mesclados sem perda de placeholders `[Nome]`/`[Nomes]`.
  - Confiança: 🟢

## Tarefas de Teste

- [ ] TT-01, Testar filtro de reunião principal (`groupId === null`) vs grupo vinculado (`groupId === '<id>'`) (ver `requirements.md`, Critérios de Aceitação)
- [ ] TT-02, Testar fallback seguro quando `contagem_atas_sacramentais` contém JSON inválido

## Tarefas de Migração de Dados

- [ ] TM-01, Unificar `contagem_atas_sacramentais` e `contagem_welcome_templates` no backup único local (`01.10`) e migrar para tabelas relacionais no Supabase (`02.03`/`02.05`)

## Ordem Sugerida
1. `T-01` → `T-02` → `TM-01`.

## Lacunas Pendentes (🔴)
- Definir se na migração `02.03` as atas continuarão por unidade+grupo com unique constraint `(unit_id, date, group_id)` equivalente ao fluxo de frequência.
