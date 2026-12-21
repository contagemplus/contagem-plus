# Sumo Conselho e Conselho da Estaca (`sumo-conselho-e-conselho-estaca`), Tarefas de Implementação

> Tarefas extraídas para refatoração (`01.04`) e migração Supabase (`02.03`/`02.05`).

## Pré-requisitos
- [ ] `persistencia-e-servicos` e `membros-familias-e-chamados` disponíveis.

## Tarefas

- [ ] T-01, Preservar ciclo de vida de reuniões e agenda regular do Conselho da Estaca
  - Origem no legado: `lib/services/stake-council.ts:144-1050`
  - Critério de pronto: Criação, conclusão com ata, cancelamento e cálculo de domingo padrão passam nos testes.
  - Confiança: 🟢

- [ ] T-02, Preservar escalas mensais de discursantes (`getFourthSundays`, publicação e conclusão)
  - Origem no legado: `lib/services/stake-schedules.ts:16-670`
  - Critério de pronto: Cálculo de 4º domingos e vinculação a unidades/grupos mantêm integridade.
  - Confiança: 🟢

- [ ] T-03, Preservar perfis do Sumo Conselho, mordomias e guias com overrides
  - Origem no legado: `lib/services/stake-sumo-profiles.ts`, `stake-council-responsibilities.ts`, `stake-stewardships-handbook.ts`, `stake-sumo-guide.ts`
  - Critério de pronto: Perfis `VA`/`RT`/`MORDOMIA`/`ORGANIZACAO` e overrides locais operam sem regressão.
  - Confiança: 🟢

## Tarefas de Teste

- [ ] TT-01, Testar transições `scheduled → completed | canceled` e `draft → published → completed` (ver `requirements.md`, Critérios de Aceitação)
- [ ] TT-02, Testar `getFourthSundays` em anos bissextos e meses de 5 domingos

## Tarefas de Migração de Dados

- [ ] TM-01, Migrar coleções de Conselho/Escalas/Sumo + overrides de guias/mordomias para Postgres com RLS por `stake_id` e card permissions (`02.03`/`02.05`)

## Ordem Sugerida
1. `T-01` → `T-02` → `T-03`.

## Lacunas Pendentes (🔴)
- Nenhuma lacuna crítica bloqueante; definir na Fase `02` se customizações do Guia/Manual serão persistidas por Estaca no banco.
