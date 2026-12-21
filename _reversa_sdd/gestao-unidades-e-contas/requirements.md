# Gestão de Unidades e Contas (`gestao-unidades-e-contas`)

> Especificação executável do módulo `gestao-unidades-e-contas` extraída do código-fonte (commit `5e18644`).

## Visão Geral
Centraliza a administração estrutural da Estaca: criação/edição/inativação de unidades e grupos vinculados, graduação de grupo para ramo, reorganização atômica de unidades (`UnitReorganization`), gestão de contas/convites/redefinição de senha (`UserAccount`, `UserInvite`, `PasswordResetToken`), configurações de indicadores da Estaca (`StakeIndicatorSettings`) e visão consolidada da Estaca (`stake-home.ts`, `stake-summary.ts`).

## Responsabilidades
- Criar, editar, inativar e reativar unidades e grupos vinculados (`stake-management.ts`).
- Graduar grupo vinculado para ramo independente (`graduateGroupToBranch`).
- Planejar e executar reorganizações atômicas de membros e famílias entre unidades (`unit-reorganization.ts`).
- Criar contas pendentes, emitir convites (2h) e tokens de redefinição de senha (30min), ativar/desativar/reativar contas e reavaliar contas após transferências (`account-management.ts`).
- Configurar parâmetros da Estaca (`stake-system-settings.ts`, `stakes.ts`) e agregar resumos da home da Estaca (`stake-home.ts`, `stake-gestao-overview.ts`, `stake-summary.ts`).

## Regras de Negócio
- Usernames seguem obrigatoriamente o padrão `^[a-z0-9]+(\.[a-z0-9]+)*$` com comprimento mínimo de `3` caracteres e unicidade validada contra `users` e `userAccounts` (`lib/services/account-management.ts:67-101`). 🟢
- `isMemberAccountActive` impede duplicação de conta ativa ou pendente para o mesmo `memberId`, permitindo reativação quando existente está inativa (`lib/services/account-management.ts:102-116`). 🟢
- `UserInvite` expira em **2 horas** (`lib/services/account-management.ts:256,568`) e `PasswordResetToken` expira em **30 minutos** (`lib/services/account-management.ts:929`). 🟢
- `hashPassword` executa simulação determinística client-side (`lib/services/account-management.ts:374-375`) — **proibida para autenticação em produção** (substituir na Fase `02.04`). 🔴
- `executeUnitReorganization` adquire o lock `contagem_plus_reorg_lock`, valida bloqueios de famílias divididas (`detectReorganizationFamilyIssues`) e contas ativas da unidade (`detectReorganizationAccountIssues` com `blocks_execution`), e executa dentro de `db.beginTransaction()` / `db.commitTransaction()` com proteção OCC (`lib/services/unit-reorganization.ts:30-504`). 🟢
- Acesso aos cards de Gestão (`frequencia_retroativa`, `gerenciamento_contas`, `unidades_estaca`, `grupos_vinculados`, `base_dados_backup`) é padrão `'alterar'` para Presidência/Secretário da Estaca e `'indisponivel'` para Sumo Conselho e Unidade (`_reversa_sdd/permissions.md:40-49`). 🟢

## Requisitos Funcionais

| ID | Requisito | Prioridade | Critério de Aceite |
|----|-----------|-----------|-------------------|
| RF-01 | Administrar ciclo de vida de unidades, grupos vinculados e graduação para ramo | Must | Criação, inativação e `graduateGroupToBranch` preservam dados e vínculos históricos |
| RF-02 | Criar contas, validar unicidade, emitir convites (2h) e tokens de reset (30min) | Must | Convites/resets respeitam TTL, validam formato de username e impedem dupla conta ativa por membro |
| RF-03 | Executar reorganização de unidades atomicamente com detecção prévia de conflitos | Must | Bloqueios por conta ativa impedem execução até regularização; rollback ocorre em `CONCURRENCY_CONFLICT` |
| RF-04 | Gerenciar janela de atividade (`activityMeetingsWindow`) e painel inicial da Estaca | Should | `stake-system-settings.ts` e `stake-home.ts` refletem unidades ativas e configurações da Estaca |

## Requisitos Não Funcionais

| Tipo | Requisito inferido | Evidência no código | Confiança |
|------|--------------------|---------------------|-----------|
| Confiabilidade | Lock `contagem_plus_reorg_lock` + transação atômica + OCC (`_version`) | `lib/services/unit-reorganization.ts:256-504`, `lib/storage.ts:386-443` | 🟢 |
| Segurança (Lacuna) | `hashPassword` client-side e tokens locais sem envio SMTP/Auth real | `lib/services/account-management.ts:374-375` | 🔴 |

> Inferido a partir do código. Validar política real de envio de convites/reset e bloqueios de reorganização antes da Fase `02`.

## Critérios de Aceitação

```gherkin
Dado uma tentativa de criar conta com username "ab" ou "nome_invalido"
Quando `isValidUsernameFormat` valida o identificador
Então retorna `false` e bloqueia a criação da conta

Dado uma reorganização selecionando um membro com conta ativa na unidade de origem
Quando `detectReorganizationAccountIssues` avalia os selecionados
Então sinaliza bloqueio (`blocks_execution`) impedindo transferência inconsistente até tratamento da conta
```

## Prioridade (MoSCoW)

| Requisito | MoSCoW | Justificativa |
|-----------|--------|---------------|
| RF-01, RF-02, RF-03 | Must | Governança estrutural da Estaca, controle de identidades e integridade de transferências |
| RF-04 | Should | Parametrização de indicadores e visão executiva inicial |

> Prioridade inferida por frequência de chamada e posição na cadeia de dependências.

## Rastreabilidade de Código

| Arquivo | Função / Classe | Cobertura |
|---------|-----------------|-----------|
| `lib/services/stake-management.ts` | `createUnit`, `inactivateUnit`, `createUnitGroup`, `graduateGroupToBranch` | 🟢 |
| `lib/services/unit-reorganization.ts` | `detectReorganizationFamilyIssues`, `detectReorganizationAccountIssues`, `executeUnitReorganization` | 🟢 |
| `lib/services/account-management.ts` | `isValidUsernameFormat`, `isMemberAccountActive`, `createPendingAccount`, `hashPassword` | 🟢 |
| `lib/services/stake-system-settings.ts`, `stake-home.ts`, `stake-summary.ts` | Configurações e painéis consolidados da Estaca | 🟢 |
