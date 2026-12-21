# Gestão de Membros, Famílias e Histórico (`membros-familias-e-chamados/gestao-membros-familias-e-historico`), Tarefas de Implementação

> Tarefas extraídas para manutenção e migração.

## Pré-requisitos
- [ ] `membros-familias-e-chamados` base disponível.

## Tarefas

- [ ] T-01, Preservar ciclo de histórico temporal em `unit-history.ts`
  - Origem no legado: `lib/services/unit-history.ts:16-194`
  - Critério de pronto: Transferências múltiplas (ida e volta) preservam todos os períodos sem perda.
  - Confiança: 🟢

- [ ] T-02, Preservar agrupamento familiar e ordenação prioritária de grupo vinculado
  - Origem no legado: `lib/services/families.ts`, `lib/services/groups.ts`
  - Critério de pronto: Listas de chamada e painéis familiares mantêm ordem e regras atuais.
  - Confiança: 🟢

## Tarefas de Teste

- [ ] TT-01, Testar transferência de ida e retorno à mesma unidade verificando `getMemberUnitAtDate` em 3 datas distintas (ver `requirements.md`, Critérios de Aceitação)
- [ ] TT-02, Testar ordenação de `sortFamilyMembers` com papéis mistos e dados parciais

## Tarefas de Migração de Dados

- [ ] TM-01, Popular tabela `member_unit_history` no Supabase a partir de `Member.unitHistory` (ou entrada inicial sintética quando ausente) na etapa `02.05`

## Ordem Sugerida
1. `T-01` → `T-02` → `TM-01`.

## Lacunas Pendentes (🔴)
- Nenhuma lacuna crítica pendente.
