# Lançamento de Frequência Dominical (`frequencia-visitantes-e-rascunhos/lancamento-frequencia-dominical`), Tarefas de Implementação

> Tarefas extraídas para manutenção e futura migração.

## Pré-requisitos
- [ ] `persistencia-e-servicos` disponível.

## Tarefas

- [ ] T-01, Preservar `evaluateNewFrequencyFlow` para unidades com e sem grupos vinculados
  - Origem no legado: `lib/attendance-new-flow.ts:37-191`
  - Critério de pronto: Comportamento idêntico no 1º domingo, dias úteis e quando todas as reuniões já existem.
  - Confiança: 🟢

- [ ] T-02, Preservar `validateSave` com as 3 barreiras e `bypassDistant`
  - Origem no legado: `lib/attendance-save-flow.ts:65-173`
  - Critério de pronto: Todas as combinações de domingo, duplicata e distância retornam o payload esperado.
  - Confiança: 🟢

## Tarefas de Teste

- [ ] TT-01, Testar seleção automática quando apenas 1 reunião está pendente vs popup quando >1 (ver `requirements.md`, Critérios de Aceitação)
- [ ] TT-02, Testar bloqueio de duplicidade e desbloqueio via `bypassDistant = true`

## Tarefas de Migração de Dados

- [ ] TM-01, Garantir constraint única no Postgres por `(unit_id, session_date, group_id)` alinhada à regra de unicidade em `02.03`

## Ordem Sugerida
1. `T-01` → `T-02`.

## Lacunas Pendentes (🔴)
- Avaliar posteriormente (mediante autorização) inclusão de autosave local na tela de chamada.
