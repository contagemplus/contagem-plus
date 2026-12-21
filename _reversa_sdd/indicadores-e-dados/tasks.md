# Indicadores e Dados (`indicadores-e-dados`), Tarefas de Implementação

> Tarefas extraídas para refatoração (`01.04`), otimização (`01.08`) e evolução pós-migração (`03.04`).

## Pré-requisitos
- [ ] `persistencia-e-servicos`, `frequencia-visitantes-e-rascunhos` e `membros-familias-e-chamados` disponíveis.

## Tarefas

- [ ] T-01, Preservar motor base (`core.ts`) e consolidação deduplicada (`consolidated-attendance.ts`)
  - Origem no legado: `lib/analytics/core.ts:4-330`, `lib/analytics/consolidated-attendance.ts:5-755`
  - Critério de pronto: `15` arquivos de teste em `lib/analytics/__tests__/` passam integralmente.
  - Confiança: 🟢

- [ ] T-02, Preservar agregadores `unit-metrics/index.ts`, `stake-metrics.ts` e `new-member-retention.ts`
  - Origem no legado: `lib/analytics/unit-metrics/index.ts:24-710`, `lib/analytics/stake-metrics.ts:634-1725`, `lib/analytics/new-member-retention.ts:172-655`
  - Critério de pronto: KPIs de unidade, estaca e retenção produzem números idênticos aos atuais em fixtures sintéticas.
  - Confiança: 🟢

- [ ] T-03, Preservar `insights-engine.ts` e `sacramental-indicators.ts`
  - Origem no legado: `lib/analytics/insights-engine.ts:50-135`, `lib/analytics/sacramental-indicators.ts`
  - Critério de pronto: Insights e indicadores de discursantes/hinos retornam classificações esperadas.
  - Confiança: 🟢

## Tarefas de Teste

- [ ] TT-01, Testar exclusão de `no_meeting`/`not_recorded` e fallback numérico (ver `requirements.md`, Critérios de Aceitação)
- [ ] TT-02, Testar deduplicação nominal no 1º domingo entre reunião principal e grupo vinculado
- [ ] TT-03, Testar variação de `activityMeetingsWindow` diferente do padrão `12`

## Tarefas de Migração de Dados

- [ ] TM-01, Garantir que consultas no Supabase retornem `sessions`, `records`, `members` e `stake_indicator_settings` em formato compatível com as funções puras de `lib/analytics/*` (`02.05` / `03.04`)

## Ordem Sugerida
1. `T-01` (núcleo e consolidação).
2. `T-02` e `T-03` (agregadores e insights).

## Lacunas Pendentes (🔴)
- Nenhuma lacuna funcional crítica; apenas avaliar memoização/queries agregadas quando o volume crescer na Fase `03.04`.
