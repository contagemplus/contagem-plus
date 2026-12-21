# Membros, Famílias e Chamados (`membros-familias-e-chamados`)

> Especificação executável do módulo `membros-familias-e-chamados` extraída do código-fonte (commit `5e18644`).

## Visão Geral
Gerencia o cadastro de membros, o histórico temporal de pertencimento por unidade (`unitHistory`), os agrupamentos familiares (`UnitFamily`), os grupos vinculados sem cadastro próprio (`UnitGroup`), os chamados locais com sincronização de liderança e utilitários de busca, nome e telefone.

## Responsabilidades
- Manter cadastro e histórico temporal de unidades dos membros (`unit-history.ts`).
- Gerenciar famílias (`families.ts`) com validação de sobrenome, papéis e ordenação hierárquica.
- Gerenciar grupos vinculados (`groups.ts`) sobre o rol da unidade responsável, preservando histórico após inativação.
- Semear e sincronizar chamados locais (`UnitCalling`) com `UnitProfile.leadership` e grupos de SUMO (`callings.ts`, `new-member-callings.ts`).
- Normalizar nomes, telefones BR e buscas de membros (`member-search.ts`, `name-formatting.ts`, `phone.ts`).

## Regras de Negócio
- Um `UnitGroup` vinculado não possui cadastro próprio de membros; utiliza o rol da `responsibleUnitId` e mantém histórico após inativação (`lib/types.ts:29-33`). 🟢
- `getMemberUnitAtDate` e `getMembersForUnitAtDate` resolvem pertencimento histórico via `Member.unitHistory[]` (`startDate`..`endDate?`), impedindo distorção de estatísticas passadas após transferências (`lib/services/unit-history.ts:41-95`). 🟢
- Transferências chamam `recordMemberUnitTransfer` e `handleMemberCallingsOnTransfer` para encerrar vigências anteriores e desocupar chamados na unidade de origem (`lib/services/unit-history.ts:96-194`). 🟢
- `sortFamilyMembers` ordena membros da família por papel (`pai` → `mae` → `filho` → `outro`), idade e nome (`lib/services/families.ts`). 🟢
- `syncCallingToLeadership` e `syncLeadershipToCallings` mantêm consistência bidirecional entre `UnitCalling` e `UnitProfile.leadership`, ajustando títulos por gênero (`adjustCallingTitleGender`) e garantindo "Membros do SUMO" (`ensureMembrosDoSumoGroup`) (`lib/services/callings.ts`). 🟢

## Requisitos Funcionais

| ID | Requisito | Prioridade | Critério de Aceite |
|----|-----------|-----------|-------------------|
| RF-01 | Consultar membros elegíveis por unidade em qualquer data histórica | Must | `getMembersForUnitAtDate` considera `unitHistory` sem misturar membros transferidos posteriormente |
| RF-02 | Agrupar e ordenar membros em famílias com validação de sobrenome | Should | `validateFamilySurname` e `sortFamilyMembers` estruturam lares sem duplicidade inconsistente |
| RF-03 | Criar, validar e inativar grupos vinculados preservando sessões históricas | Should | `validateGroupSessionScope` e `validateMemberGroupAssignment` respeitam o vínculo à unidade responsável |
| RF-04 | Sincronizar chamados locais com liderança do perfil da unidade | Should | Alteração em `UnitCalling` reflete em `UnitProfile.leadership` e vice-versa |

## Requisitos Não Funcionais

| Tipo | Requisito inferido | Evidência no código | Confiança |
|------|--------------------|---------------------|-----------|
| Integridade | Preservação temporal de vínculos e histórico após transferências ou inativação | `lib/services/unit-history.ts:41-194`, `lib/types.ts:29-33` | 🟢 |
| Qualidade de dados | Normalização de nomes, busca acento-insensível e formatação telefônica BR | `lib/utils/member-search.ts`, `lib/utils/name-formatting.ts`, `lib/utils/phone.ts` | 🟢 |

> Inferido a partir do código. Validar regras de desligamento definitivo vs transferência externa com o usuário.

## Critérios de Aceitação

```gherkin
Dado o "Membro Exemplo A" transferido da Unidade 1 para a Unidade 2 em 2026-06-01
Quando `getMemberUnitAtDate` é consultado para 2026-05-10
Então retorna Unidade 1, preservando a lista histórica daquela data

Dado uma família com papéis `filho`, `mae` e `pai`
Quando `sortFamilyMembers` é executado
Então a ordem resultante coloca `pai`, depois `mae` e depois `filho`
```

## Prioridade (MoSCoW)

| Requisito | MoSCoW | Justificativa |
|-----------|--------|---------------|
| RF-01 | Must | Base para lista de chamada, indicadores históricos e reorganizações |
| RF-02, RF-03, RF-04 | Should | Organização familiar, grupos vinculados e estrutura de chamados da unidade |

> Prioridade inferida por frequência de chamada e posição na cadeia de dependências.

## Rastreabilidade de Código

| Arquivo | Função / Classe | Cobertura |
|---------|-----------------|-----------|
| `lib/services/unit-history.ts` | `getMemberUnitAtDate`, `getMembersForUnitAtDate`, `recordMemberUnitTransfer`, `handleMemberCallingsOnTransfer` | 🟢 |
| `lib/services/families.ts` | `validateFamilySurname`, `sortFamilyMembers`, `groupPresentMembersByFamily` | 🟢 |
| `lib/services/groups.ts` | `validateGroupSessionScope`, `validateMemberGroupAssignment`, `sortMembersForCallList` | 🟢 |
| `lib/services/callings.ts` | `seedDefaultCallingsForUnit`, `adjustCallingTitleGender`, `syncCallingToLeadership` | 🟢 |
| `lib/services/new-member-callings.ts` | Acompanhamento de chamados de novos membros | 🟢 |
| `lib/utils/member-search.ts`, `name-formatting.ts`, `phone.ts` | Normalização de busca, nomes e telefones | 🟢 |
