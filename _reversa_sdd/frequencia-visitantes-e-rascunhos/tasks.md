# Frequência, Visitantes e Rascunhos (`frequencia-visitantes-e-rascunhos`), Tarefas de Implementação

> Tarefas extraídas para refatoração (`01.04`) e migração para Supabase (`02.05`).

## Pré-requisitos
- [ ] `persistencia-e-servicos` e `membros-familias-e-chamados` disponíveis.

## Tarefas

- [ ] T-01, Preservar máquina de decisão de nova frequência (`evaluateNewFrequencyFlow`) e aviso de 1º domingo
  - Origem no legado: `lib/attendance-new-flow.ts:37-191`
  - Critério de pronto: Todos os cenários (sem grupos, com grupos, 1º domingo, não-domingo, existente) retornam a ação exata esperada.
  - Confiança: 🟢

- [ ] T-02, Preservar barreiras de `validateSave` e reset `cancelNoMeetingConfirmation`
  - Origem no legado: `lib/attendance-save-flow.ts:47-173`
  - Critério de pronto: Bloqueios de não-domingo, duplicidade e domingos distantes intermediários funcionam sem sugerir domingos futuros.
  - Confiança: 🟢

- [ ] T-03, Preservar registro de `rosterSnapshot` e snapshots nominais em `AttendanceRecord`
  - Origem no legado: `lib/types.ts:196-228`
  - Critério de pronto: Alterações posteriores em `Member` não alteram indicadores históricos já gravados.
  - Confiança: 🟢

- [ ] T-04, Preservar geração e listagem de permissões retroativas (`retroactive-attendance.ts`)
  - Origem no legado: `lib/services/retroactive-attendance.ts:27-179`
  - Critério de pronto: Apenas domingos pendentes das últimas 26 semanas são listados e links gerados validam que a data é domingo.
  - Confiança: 🟢

## Tarefas de Teste

- [ ] TT-01, Testar fluxo feliz de chamada dominical nominal, numérica e `no_meeting` (ver `requirements.md`, Critérios de Aceitação)
- [ ] TT-02, Testar rejeição de data não-domingo e sessão duplicada para mesmo `(unitId, sessionDate, groupId)`
- [ ] TT-03, Testar cálculo de domingos pendentes e geração de link retroativo

## Tarefas de Migração de Dados

- [ ] TM-01, Migrar `AttendanceSession`, `AttendanceRecord` (com snapshots) e `RetroactivePermission` para tabelas Postgres com índice único `(unit_id, session_date, coalesce(group_id, ''))` na etapa `02.03`/`02.05`

## Ordem Sugerida
1. `T-01` e `T-02` (regras puras de abertura e validação).
2. `T-03` e `T-04` (persistência de snapshots e links retroativos).

## Lacunas Pendentes (🔴)
- Decidir com o usuário se deve ser adicionado autosave de rascunho local para chamada dominical em andamento (fora de `01.01`, requer autorização por ser novo comportamento).
