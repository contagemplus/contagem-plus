# Reorganização Atômica e Contas (`gestao-unidades-e-contas/reorganizacao-atomica-e-contas`)

> Caso de uso aninhado de `gestao-unidades-e-contas` (`granularity = hybrid`).

## Visão Geral
Detalha os dois fluxos críticos de governança da Estaca: a reorganização em lote de membros/famílias entre unidades com integridade transacional e o ciclo completo de contas de acesso (convite, ativação, desativação e redefinição de senha).

## Responsabilidades
- Detectar famílias divididas (`detectReorganizationFamilyIssues`) e contas bloqueantes (`detectReorganizationAccountIssues`).
- Persistir/descartar rascunho (`saveReorganizationDraft`, `discardReorganizationDraft`) e executar transferência atômica (`executeUnitReorganization`).
- Gerar username válido único, criar conta pendente, emitir convite (2h) e processar reset (30min).
- Reavaliar contas vinculadas após transferência de membro (`evaluateMemberAccountsOnTransfer`).

## Regras de Negócio
- `executeUnitReorganization` não prossegue se houver issue com severidade `blocks_execution` (`lib/types.ts:1158`, `lib/services/unit-reorganization.ts:103-178`). 🟢
- `getMissingFamilyMemberIds` identifica membros da mesma família deixados de fora da seleção para evitar divisão acidental (`lib/services/unit-reorganization.ts:83`). 🟢
- `UserInvite` expira após 2 horas e passa de `'Pendente'` para `'Expirado'` ou `'Cancelado'` se novo convite for emitido (`_reversa_sdd/state-machines.md:35-42`). 🟢
- `PasswordResetToken` expira em 30 minutos e é invalidado após uso único (`lib/services/account-management.ts:929`). 🟢

## Requisitos Funcionais

| ID | Requisito | Prioridade | Critério de Aceite |
|----|-----------|-----------|-------------------|
| RF-01 | Validar pré-condições de famílias e contas antes de executar reorganização | Must | `detectReorganizationFamilyIssues` e `detectReorganizationAccountIssues` reportam todos os impedimentos |
| RF-02 | Executar transferência em lote atomicamente gravando `transferredMembersSnapshot` | Must | Todos os membros/famílias mudam de unidade juntos ou nenhum muda em erro |
| RF-03 | Gerenciar ciclo completo de conta (`pending → active ↔ inactive`) e tokens temporários | Must | Tokens expirados ou já utilizados são recusados na ativação/redefinição |

## Requisitos Não Funcionais

| Tipo | Requisito inferido | Evidência no código | Confiança |
|------|--------------------|---------------------|-----------|
| Atomicidade | Lock `contagem_plus_reorg_lock` + transação `LocalStorageDB` com OCC `_version` | `lib/services/unit-reorganization.ts:256-504` | 🟢 |

> Inferido a partir do código. Validar comportamento de lock em caso de falha abrupta da aba durante `01.03`.

## Critérios de Aceitação

```gherkin
Dado uma reorganização com 5 membros selecionados incluindo uma família completa sem contas bloqueantes
Quando `executeUnitReorganization` é executado sem conflito de `_version`
Então o status da reorganização passa para `completed`, `unitHistory` dos 5 membros é atualizado e `transferredMembersSnapshot` é salvo

Dado um `UserInvite` gerado há 2 horas e 5 minutos
Quando o usuário tenta ativar a conta em `/convite/[token]`
Então o token é recusado como expirado e a conta permanece `pending`
```

## Prioridade (MoSCoW)

| Requisito | MoSCoW | Justificativa |
|-----------|--------|---------------|
| RF-01, RF-02, RF-03 | Must | Operações irreversíveis ou sensíveis de identidade e estrutura da Estaca |

> Prioridade inferida por frequência de chamada e posição na cadeia de dependências.

## Rastreabilidade de Código

| Arquivo | Função / Classe | Cobertura |
|---------|-----------------|-----------|
| `lib/services/unit-reorganization.ts` | `detectReorganizationFamilyIssues`, `getMissingFamilyMemberIds`, `detectReorganizationAccountIssues`, `executeUnitReorganization` | 🟢 |
| `lib/services/account-management.ts` | `generateSuggestedUsername`, `isValidUsernameFormat`, `isUsernameAvailable`, `isMemberAccountActive` | 🟢 |
