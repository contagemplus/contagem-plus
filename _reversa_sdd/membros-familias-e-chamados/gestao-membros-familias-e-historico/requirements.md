# Gestão de Membros, Famílias e Histórico (`membros-familias-e-chamados/gestao-membros-familias-e-historico`)

> Caso de uso aninhado de `membros-familias-e-chamados` (`granularity = hybrid`).

## Visão Geral
Detalha o gerenciamento do rol da unidade, grupos vinculados, vínculo familiar, histórico temporal de transferências e reflexo em chamados locais.

## Responsabilidades
- Cadastrar/editar membros com organização, faixa etária, participação na chamada e status missionário (`amigo_da_igreja`, `novo_membro`, `membro`).
- Registrar histórico temporal em `Member.unitHistory` em transferências.
- Gerenciar famílias (`UnitFamily`) e grupos vinculados (`UnitGroup`) sem duplicar cadastro de membros.
- Sincronizar atribuições de chamados ao editar ou transferir membros.

## Regras de Negócio
- `getMemberUnitHistory` sintetiza histórico base quando `unitHistory` está ausente, evitando quebra em cadastros antigos (`lib/services/unit-history.ts:16-40`). 🟢
- Grupos vinculados não possuem tabela independente de membros; membros da unidade responsável são apenas priorizados via `assignedGroupId` (`sortMembersForCallList`, `lib/services/groups.ts`). 🟢
- Transferência de membro dispara `handleMemberCallingsOnTransfer` para liberar chamados incompatíveis na unidade anterior (`lib/services/unit-history.ts:194`). 🟢
- `sortFamilyMembers` garante ordem hierárquica consistente nos painéis de frequência e famílias (`lib/services/families.ts`). 🟢

## Requisitos Funcionais

| ID | Requisito | Prioridade | Critério de Aceite |
|----|-----------|-----------|-------------------|
| RF-01 | Registrar e consultar histórico temporal `unitHistory` de cada membro | Must | Consulta por data histórica retorna a unidade vigente naquele domingo |
| RF-02 | Associar membros a famílias e ordenar papéis | Should | Agrupamento por família na chamada e na aba famílias reflete papéis e sobrenome |
| RF-03 | Vincular membros da unidade responsável a grupos sem duplicar registro | Should | Lista de chamada do grupo prioriza membros com `assignedGroupId === groupId` |

## Requisitos Não Funcionais

| Tipo | Requisito inferido | Evidência no código | Confiança |
|------|--------------------|---------------------|-----------|
| Integridade | Normalização de datas `YYYY-MM-DD` em `normalizeDateOnly` antes de comparar intervalos históricos | `lib/services/unit-history.ts:6-15` | 🟢 |

> Inferido a partir do código. Validar caso de retorno de membro à unidade de origem com múltiplos períodos em `unitHistory`.

## Critérios de Aceitação

```gherkin
Dado um membro sem `unitHistory` preenchido pertencente à Unidade Exemplo 1
Quando `getMemberUnitAtDate` é consultado para qualquer data válida
Então retorna `unitId` da Unidade Exemplo 1 via histórico implícito

Dado um membro designado para um grupo vinculado ativo
Quando `sortMembersForCallList` ordena a lista do grupo
Então membros com `assignedGroupId` correspondente aparecem antes dos demais membros da unidade
```

## Prioridade (MoSCoW)

| Requisito | MoSCoW | Justificativa |
|-----------|--------|---------------|
| RF-01 | Must | Sem histórico temporal correto, indicadores retroativos e reorganizações falham |
| RF-02, RF-03 | Should | Essenciais para acompanhamento familiar e funcionamento dos grupos vinculados |

> Prioridade inferida por frequência de chamada e posição na cadeia de dependências.

## Rastreabilidade de Código

| Arquivo | Função / Classe | Cobertura |
|---------|-----------------|-----------|
| `lib/services/unit-history.ts` | `normalizeDateOnly`, `getMemberUnitHistory`, `getMemberUnitAtDate`, `recordMemberUnitTransfer` | 🟢 |
| `lib/services/families.ts` | `sortFamilyMembers`, `groupAttendanceRecordsByFamily` | 🟢 |
| `lib/services/groups.ts` | `sortMembersForCallList`, `validateMemberGroupAssignment` | 🟢 |
