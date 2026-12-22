---
schemaVersion: 1
generatedAt: "2026-12-21T22:50:00-03:00"
reversa:
  version: "1.3.6"
kind: ambiguity_log
producedBy: orchestrator
---

# Log de Decisões e Ambiguidades Pendentes — Etapa 02.01

> Nenhum cargo novo foi inventado e nenhum acesso foi ampliado.
> As **6 decisões abaixo exigem confirmação explícita do usuário** antes da execução de `02.03`–`02.05`.

## PENDENTES (aguardando confirmação humana)

### `DEC-01` — Visibilidade em tela de `/estaca/dados` para Sumo Conselheiro (`MANUAL_REVIEW` de `01.03`/`01.05`)
- **Contexto:** exportações já filtram apenas unidades delegadas (`allowedUnitIds`), mas a visualização em tela de `/estaca/dados` precisa de regra definitiva no RLS (`02.03`).
- **Opção A (Recomendada):** restringir `/estaca/dados` via RLS às unidades delegadas em `user_unit_delegations` (coerente com as exportações e princípio de menor privilégio).
- **Opção B:** permitir visualização apenas de indicadores agregados da Estaca (sem nomes individuais nem listas nominais).

### `DEC-02` — Identificador de login no Supabase Auth (`02.04`)
- **Contexto:** contas legadas usam apenas `username` (sem e-mail obrigatório). O Supabase Auth opera nativamente com e-mail/senha.
- **Opção A (Recomendada):** solicitar e-mail real no fluxo de convite/ativação (mantendo `username` como apelido exibido e permitindo recuperação de senha nativa por e-mail).
- **Opção B:** manter login exclusivamente por `username` usando e-mail sintético interno (`<username>@interno.invalid`), com recuperação de senha mediada pelo administrador da Estaca.

### `DEC-03` — Política do bucket `conference-assets` no Supabase Storage (`02.03`/`02.05`)
- **Contexto:** imagens enviadas para formulários públicos de conferência (`.data/uploads/*`) precisam ser exibidas em `/confirmar-presenca/[token]` e preview OG.
- **Opção A (Recomendada):** bucket **privado** servido via Route Handler / URL assinada apenas enquanto o formulário estiver com `status = 'open'` (maior privacidade e controle de revogação).
- **Opção B:** bucket **público** restrito apenas a imagens de cabeçalho/OG (menor latência e sem custo de assinatura, porém acessíveis diretamente pela URL mesmo após encerrar o formulário).

### `DEC-04` — Granularidade do cutover de dados reais (`02.05`)
- **Opção A (Recomendada):** cutover por **Estaca inteira** (importação única idempotente + reconciliação completa + rollback via feature flag).
- **Opção B:** migração gradual **unidade por unidade** (exige convivência híbrida temporária mais complexa entre dados locais e remotos).

### `DEC-05` — Escopo da 1ª onda de chaves paralelas (`02.05`)
- **Contexto:** `contagem_atas_sacramentais` e `contagem_welcome_templates` já entram no backup unificado v2 (`01.10`). Restam escalas (`contagem_speaking_schedule_*`), overrides de guias/mordomias e preferências de notificação.
- **Opção A (Recomendada):** incluir escalas mensais, overrides de guias/mordomias e preferências já na **1ª onda** da migração (`02.05`), eliminando todas as chaves de domínio no `LocalStorage`.
- **Opção B:** migrar núcleo + atas + conferências na 1ª onda e manter escalas/guias/preferências para uma 2ª onda curta.

### `DEC-06` — Troca de contexto Estaca ↔ Unidade (`02.04`)
- **Contexto:** hoje `switchActiveUnit` / `switchActiveToStake` fazem reload completo via `window.location`.
- **Opção A (Recomendada):** evoluir para troca reativa de contexto em memória/estado (sem reload completo quando possível), preservando o isolamento de sessão server-side.
- **Opção B:** manter o reload completo atual para simplicidade máxima na 1ª entrega em nuvem.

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
