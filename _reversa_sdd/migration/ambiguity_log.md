---
schemaVersion: 1
generatedAt: "2026-12-21T23:35:00-03:00"
reversa:
  version: "1.3.6"
kind: ambiguity_log
producedBy: orchestrator
---

# Log de Decisões e Ambiguidades — Etapa 02.01

> Nenhum cargo novo foi inventado e nenhum acesso foi ampliado.
> Todas as **6 decisões (`DEC-01`..`DEC-06`) foram confirmadas explicitamente pelo usuário** em `21/12/2026`.

## PENDENTES

*(Nenhuma decisão pendente na etapa `02.01`.)*

## RESOLVIDOS COM DECISÃO HUMANA (`21/12/2026`)

### `DEC-01` — Opção A (Aprovada): `/estaca/dados` para Sumo Conselheiro
- **Decisão:** restringir `/estaca/dados` via RLS às unidades delegadas em `user_unit_delegations`, mantendo total coerência com as exportações PDF/Excel e o princípio de menor privilégio.

### `DEC-02` — Opção A + recuperação assistida segura (Aprovada): Login e recuperação de senha no Supabase Auth
- **Decisão:**
  1. **E-mail real obrigatório** no registro/ativação da conta (mantendo `username` como apelido/login exibido).
  2. **Autorrecuperação por e-mail:** o próprio usuário pode solicitar redefinição de senha via Supabase Auth.
  3. **Link assistido pelo líder:** o líder autorizado da Estaca (`gerenciamento_contas = 'alterar'`) continua podendo gerar um link de recuperação de uso único e expiração curta via backend seguro (Supabase Auth server-side, ex.: `auth.admin.generateLink({ type: 'recovery' })`).
  4. **Privacidade e criptografia de senhas:** todas as senhas ficam armazenadas com hash/criptografia exclusivamente no **Supabase Auth (`auth.users`)** — **nenhum líder ou tabela `public.*` tem acesso às senhas** (nem em texto puro nem reversível), e a geração do link é registrada em `audit_logs`.

### `DEC-03` — Opção A (Aprovada): Bucket `conference-assets` privado
- **Decisão:** bucket **privado** no Supabase Storage, servido via Route Handler / URL assinada apenas enquanto o formulário estiver com `status = 'open'`.

### `DEC-04` — Opção A (Aprovada): Cutover por Estaca inteira
- **Decisão:** importação única idempotente por Estaca inteira com reconciliação automática completa e rollback via feature flag `NEXT_PUBLIC_DATA_BACKEND`.

### `DEC-05` — Opção A (Aprovada): Chaves paralelas na 1ª onda (`02.05`)
- **Decisão:** incluir escalas mensais (`contagem_speaking_schedule_*`), overrides de guias/mordomias e preferências de notificação já na **1ª onda** de migração.

### `DEC-06` — Opção A (Aprovada): Troca reativa Estaca ↔ Unidade
- **Decisão:** evoluir `switchActiveUnit` / `switchActiveToStake` para estado reativo sem reload completo da página quando possível, preservando validação server-side da sessão.

## RESOLVIDOS COM DECISÃO HUMANA (Fase `01` / `questions.md`)
- `Q1` Autosave de chamada dominical → entregue localmente em `01.11` (`attendance-draft.ts`).
- `Q2` Expiração de `RetroactivePermission` em 48h → entregue em `01.03` + CSPRNG em `01.12`.
- `Q3` Atas no backup unificado + OCC → entregue em `01.10` (`local-backup.ts` v2 + `_version`).
- `Q4` Opção de permanecer conectado no login → planejada em `02.04`.
- `Q5` Autocomplete público mínimo `{ ref, fullName }` → mantido.
- `Q6` Web Push com app fechado → planejado para `02.x`/`03.x`.
- `Q7` Arquivamento sem exclusão física + `UnitCalling` como fonte única → incorporado em `target_data_model.md`.
- `Q8` Retenção histórica e RLS estrito de notas missionárias → incorporado em `target_architecture.md`.

## REFERIDOS À CODIFICAÇÃO
- Substituir `Map` em memória de `checkRateLimit` por `rate_limit_buckets` (`02.08`).
- Avaliar migração da CSP `'unsafe-inline'` para nonces por requisição (`02.08`/`03.10`).
- Corrigir vínculo `scope`/`userId` no handler `pushsubscriptionchange` de `public/sw.js` (`02.x`/`03.x`).
