# Máquinas de Estado — Contagem+ (Fase 3: Detective)

- **Versão de referência:** commit `5e18644`
- **Escala de confiança:** 🟢 CONFIRMADO | 🟡 INFERIDO | 🔴 LACUNA

---

## 1. Sessão de Frequência (`AttendanceSession.status`) 🟢 CONFIRMADO

```mermaid
stateDiagram-v2
    [*] --> not_recorded : Domingo sem lancamento
    not_recorded --> completed : Salvar chamada nominal ou numerica
    not_recorded --> no_meeting : Justificar nao houve reuniao
    completed --> no_meeting : Alterar para justificativa (com confirmacao)
    no_meeting --> completed : Retomar lancamento ou editar sessao
    completed --> completed : Editar presencas ou visitantes
```

- **Fonte:** `lib/types.ts:209`, `lib/attendance-save-flow.ts:39-54`, `lib/analytics/core.ts`.
- **Invariante:** Somente `completed` entra nas médias de frequência.

---

## 2. Ciclo de Conta, Convite e Redefinição de Senha 🟢 CONFIRMADO

```mermaid
stateDiagram-v2
    [*] --> pending : createPendingAccount (gera UserInvite 2h)
    pending --> active : activateAccount via /convite/token
    active --> inactive : deactivateUserAccount (ou transferencia)
    inactive --> active : reactivateUserAccount
```

```mermaid
stateDiagram-v2
    [*] --> Pendente : Gerar convite (2h) ou reset (30min)
    Pendente --> Utilizado : Token consumido dentro do prazo
    Pendente --> Expirado : Data atual > expiresAt
    Pendente --> Cancelado : deleteGeneratedInvite / novo convite (apenas UserInvite)
```

- **Fonte:** `lib/types.ts:1065-1117`, `lib/services/account-management.ts:238-1045`.

---

## 3. Reorganização de Unidades (`UnitReorganization.status`) 🟢 CONFIRMADO

```mermaid
stateDiagram-v2
    [*] --> draft : saveReorganizationDraft
    draft --> draft : Atualizar selecao de membros/familias
    draft --> completed : executeUnitReorganization (sem bloqueios + lock + transacao)
    draft --> cancelled : discardReorganizationDraft / cancelamento
```

- **Fonte:** `lib/types.ts:1122`, `lib/services/unit-reorganization.ts`.

---

## 4. Conferência da Estaca e Escala de Discursantes 🟢 CONFIRMADO

```mermaid
stateDiagram-v2
    [*] --> draft : Criar conferencia ou escala mensal
    draft --> scheduled : Agendar conferencia (StakeConference)
    draft --> published : publishStakeSpeakingProgram (StakeSpeakingProgram)
    scheduled --> completed : Concluir conferencia
    published --> completed : completeStakeSpeakingProgram
    draft --> canceled : Cancelar
    scheduled --> canceled : Cancelar
    published --> canceled : cancelStakeSpeakingProgram
```

- **Fonte:** `lib/types.ts:534,545`, `lib/services/stake-conferences.ts`, `lib/services/stake-schedules.ts`.

---

## 5. Reunião do Conselho da Estaca (`StakeCouncilMeeting.status`) 🟢 CONFIRMADO

```mermaid
stateDiagram-v2
    [*] --> scheduled : createStakeCouncilMeeting
    scheduled --> completed : completeStakeCouncilMeeting
    scheduled --> canceled : cancelStakeCouncilMeeting
```

- **Fonte:** `lib/types.ts:438`, `lib/services/stake-council.ts`.

---

## 6. Coordenação Missionária (Reunião Guiada e Ações) 🟢 CONFIRMADO

```mermaid
stateDiagram-v2
    [*] --> Rascunho : Salvar com isDraft = true
    Rascunho --> Rascunho : Atualizar discussoes e acoes temporarias
    Rascunho --> Concluida : saveGuidedMeeting (isDraft = false)
    Rascunho --> [*] : discardGuidedMeetingDraft
```

```mermaid
stateDiagram-v2
    [*] --> planned : Acao criada na reuniao guiada
    planned --> in_progress : Em andamento
    planned --> completed : Realizada na revisao
    in_progress --> completed : Concluida
    in_progress --> not_completed : Nao realizada
    completed --> reviewed : Revisada em reuniao posterior
    planned --> unverified : Nao informada / nao verificada
    planned --> cancelled : Cancelada
```

- **Fonte:** `lib/types.ts:831,895`, `lib/services/missionary-guided-service.ts`.

---

## 7. Status Espiritual / Temporal do Membro (`Member.memberStatus`) 🟢 CONFIRMADO / 🟡 INFERIDO

```mermaid
stateDiagram-v2
    [*] --> amigo_da_igreja : Cadastro como Visitante / Amigo da Igreja
    amigo_da_igreja --> novo_membro : Registro de baptismDate / conversao
    novo_membro --> membro : Decurso de prazo apos batismo (calculado por calculateMemberStatusAtDate)
```

- **Fonte:** `lib/types.ts:126`, `lib/analytics/member-status.ts`.

---

## 8. Formulário Público de Conferência & Permissão Retroativa 🟢 CONFIRMADO

```mermaid
stateDiagram-v2
    [*] --> open : Criar formulario com status open
    open --> closed : toggleConferenceFormStatus ou ultima sessao expirada (isConferenceFormExpired)
    closed --> open : Reabrir formulario (se nao expirado)
```

```mermaid
stateDiagram-v2
    [*] --> active : createRetroactiveLink
    active --> used : Lancamento retroativo concluido
    active --> expired : Expiracao temporal / invalidacao
```

- **Fonte:** `lib/types.ts:1019,1323`, `lib/services/conference-confirmation-forms.ts:457-470`, `lib/services/retroactive-attendance.ts`.
