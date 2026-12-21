# Conselho e Escalas de Discursantes (`sumo-conselho-e-conselho-estaca/conselho-e-escalas-discursantes`), Tarefas de Implementação

> Tarefas extraídas para manutenção e migração.

## Pré-requisitos
- [ ] `sumo-conselho-e-conselho-estaca` base disponível.

## Tarefas

- [ ] T-01, Preservar CRUD, agenda regular e ata do Conselho da Estaca
  - Origem no legado: `lib/services/stake-council.ts:144-1037`
  - Critério de pronto: Reuniões, apoios e desobrigações mantêm integridade referencial com membros e chamados.
  - Confiança: 🟢

- [ ] T-02, Preservar fluxo `draft → published → completed | canceled` das escalas de discursantes
  - Origem no legado: `lib/services/stake-schedules.ts:309-665`
  - Critério de pronto: Escalas mensais respeitam 4º domingos e vinculação a unidades/grupos.
  - Confiança: 🟢

## Tarefas de Teste

- [ ] TT-01, Testar publicação de escala mensal e emissão de anúncio (ver `requirements.md`, Critérios de Aceitação)
- [ ] TT-02, Testar erro em `requireStakeCouncilMeeting` para ID inexistente

## Tarefas de Migração de Dados

- [ ] TM-01, Migrar programas e designações de discursantes + reuniões do conselho para tabelas Postgres com FKs explícitas (`02.03`/`02.05`)

## Ordem Sugerida
1. `T-01` → `T-02`.

## Lacunas Pendentes (🔴)
- Nenhuma lacuna crítica adicional.
