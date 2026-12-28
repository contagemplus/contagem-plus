# Lacunas e Decisões — Contagem+

> Atualizado na revisão final da Fase `03-Pos-deploy` (etapa `03.12`, referência `main` em `5724778`, branch `feat/03.12-final-readiness-review` | `2026-12-27`)
> Nível de documentação: `completo`

---

## 1. Decisões de Produto Validadas pelo Stakeholder (8/8)

Todas as `8` perguntas de validação em [`_reversa_sdd/questions.md`](_reversa_sdd/questions.md) foram respondidas. Situação atual após a Fase `03` (`03.12`):

1. **Autosave na chamada dominical (`frequencia-visitantes-e-rascunhos`)** — **Concluído (`01.11`, `99c1b71`; revalidado `03.12`)** via `lib/storage/attendance-draft.ts` (`contagem_plus_attendance_draft_v1:*`, TTL 24h, auto-save, restauração pós-recarga e limpeza em save/descarte) + sincronização offline idempotente (`02.06`–`02.07`, `lib/sync/*`).
2. **Expiração de `RetroactivePermission` (`frequencia-visitantes-e-rascunhos`)** — **Concluído (`01.03`, `01.12`, `03.04`)**: expiração após **48 horas**, token CSPRNG 128 bits e trigger server-side endurecido `private.enforce_retroactive_consume_fields()` cobrindo 11 colunas imutáveis + janela `used_at`.
3. **Consolidação de atas sacramentais no backup único e proteção em edição simultânea (`atas-sacramentais` / `persistencia-e-servicos`)** — **Concluído (`01.10`, `02.05`, `02.07`)**: backup unificado `schemaVersion = 2`, OCC local (`_version`) e RPC transacional `save_sacramental_minute_atomic` (`FOR UPDATE`, OCC `40001`, idempotência).
4. **Permanência de sessão na tela de login (`auth-e-acesso`)** — **Concluído (`02.04`, `f84922a`)**: opção `rememberMe` em `app/login/page.tsx` integrada ao Supabase Auth (`@supabase/ssr`), `proxy.ts`, `/auth/callback` (PKCE/OTP anti-*Open Redirect*) e política gratuita de senha (`lib/security/password-policy.ts`).
5. **Autocomplete público de conferências (`conferencias-e-formularios-publicos`)** — **Concluído e endurecido (`03.03`, `03.08`, `03.09`)**: projeção mínima `{ ref, fullName }`, `Cache-Control: no-store`, `X-Robots-Tag`, exclusão de menores `< 18` (`isMinorMemberForPublicDirectory`), expurgo `unitDirectorySnapshot = []` ao encerrar/expirar (`D+1`) e persistência multi-instância em `public.conference_confirmation_forms`/`responses`.
6. **Web Push com aplicativo fechado (`notificacoes-e-pwa`)** — **Parcial / `N/A` parcial Free-Tier (`03.07`)**: persistência real em `public.push_subscriptions` (`FORCE RLS`, `409` cross-user), correção de `public/sw.js` (`/auth/` bloqueado, `pushsubscriptionchange` seguro, sanitização de payload) e `nativeBody` genérico **concluídos**. Disparo agendado em servidor permanece manual/dependente de chaves VAPID e sem cron pago (`$0` Free-Tier).
7. **Arquivamento de saída externa e fonte única de chamados (`membros-familias-e-chamados`)** — **Concluído (`02.03`, `02.05`, `02.07`)**: `archived_at` preservando `attendance_records` sem exclusão física e schema relacional com `unit_callings` + RPC `create_member_with_history` / `execute_unit_reorganization_atomic`.
8. **Retenção histórica e RLS de notas missionárias (`coordenacao-missionaria`)** — **Concluído (`02.03`, `03.09`, `03.10`)**: `coordination_notes` e `ministration_notes` protegidos por `FORCE RLS` por `unit_id`/`stake_id`, zero presença em exportações PDF/Excel, fora do outbox offline sensível e redigidos em `safe-logger.ts`. Definição jurídica dos prazos formais de retenção permanece com o controlador (`03.09`).

---

## 2. Decisões Pendentes de Validação Humana (0/8 de produto)

Nenhuma decisão de produto/negócio pendente em [`_reversa_sdd/questions.md`](_reversa_sdd/questions.md).

---

## 3. Dívidas Arquiteturais de `01.14` — Status Pós-`03.12`

1. **Ausência de banco relacional e limite de `~5MB` no `LocalStorage`** — **RESOLVIDO (`02.03`, `02.05`, `02.07`)**: `45/45` tabelas com `ENABLE + FORCE RLS`, `7` migrations, dual-backend `lib/repositories/*` e importador transacional `scripts/migrate-local-to-supabase.ts` (`dryRun` + rollback real).
2. **Autenticação client-side sem validação real em servidor** — **RESOLVIDO (`02.04`, `03.02`)**: Supabase Auth (`@supabase/ssr`), `proxy.ts`, RBAC server-side, MFA TOTP `aal2` para `estaca`/`geral` e política forte gratuita (`password-policy.ts`).
3. **Emissão client-trusted de `cf_admin_session` em `/api/conference-forms/session`** — **RESOLVIDO (`02.04`, `03.02`)**: validação por sessão server-side e bloqueio de IDOR/CSRF cross-stake.
4. **Endpoint `/api/notifications/push/subscribe` sem autenticação server-side** — **RESOLVIDO (`03.02`, `03.07`)**: autenticação obrigatória, bloqueio de `stakeId`/`scope`/`unitId` forjados, `409` cross-user e persistência em `public.push_subscriptions`.
5. **Persistência server-side em `.data/` e rate limiter em memória** — **RESOLVIDO (`03.02`, `03.04`, `03.08`, `03.11`)**: `public.rate_limit_buckets` + RPC 1-RTT `consume_rate_limit_bucket`, persistência Supabase multi-instância em `conference_confirmation_forms`/`responses` + Storage privado `conference-assets`, limpeza de `.data/` residual e isolamento total de testes em `os.tmpdir()`.
6. **Fragmentação residual de chaves locais fora de `DbData`** — **RESOLVIDO (`02.05`)**: `sacramental_minutes`, `welcome_member_templates`, `stake_guide_overrides`, `missionary_coordination_*` incluídos no importador/reconciliação de `18` entidades.
7. **Trade-offs de CSP e dependências transitivas residuais (`01.12`)** — **ATUALIZADO (`03.07`, `03.10`, `03.12` hardening)**: **`npm audit` = `0` vulnerabilidades** (`dev` + `prod`), **`Material Symbols Outlined` 100% self-hosted (`wOF2`) eliminando `ZAP #90003` (`16 → 0`) e removendo Google Fonts da CSP**. Trade-off consciente mantido e documentado em `docs/runbook-operacao-manutencao-free-tier.md`: `ZAP #10055` (`CSP script-src 'unsafe-inline'` — `unsafe-eval` removido em prod) para preservar `○ Static` (`80` páginas) e a cota `4 CPU-h/mês` da Vercel Hobby.

---

## 4. Pendências e Bloqueadores Reais Pré-Fase `04` (`03.12`)

1. **Validação jurídica LGPD (`03.09`) — BLOQUEIO PARA `04.01` / `04.02`:** preenchimento dos campos `[PREENCHER...]` e aprovação de [`docs/governanca-lgpd-templates-03.09.md`](../docs/governanca-lgpd-templates-03.09.md) pelo controlador (Art. 7º/11º/14/18/33/41/48).
2. **Revogação / isolamento de conectores pré-`04.01` (`03.11`, Seção 8) — BLOQUEIO PARA `04.01`:** desconectar `supabase_mcp` e `vercel-plugin_vercel` (ou criar Produção em conta/organização separada nunca conectada ao MCP) e restringir escopos de escrita do OAuth GitHub `contagemplus`.
3. **Testes manuais em aparelhos físicos Android/iOS (`03.07`) — PENDENTE ANTES DO PILOTO `04.04`:** seguir [`docs/guia-validacao-fisica-android-ios-03.07.md`](../docs/guia-validacao-fisica-android-ios-03.07.md).
4. **`MANUAL_REVIEW` `01.03` (`/estaca/dados` para Sumo Conselheiro restrito) — RESOLVIDO (`03.12` hardening):** `app/(app)/estaca/dados/client.tsx` agora repassa `allowedUnitIds: hasFullUnitAccess ? undefined : responsibleUnitIds` em `getStakeAnalytics(...)`, reutiliza `analytics` escopado nas exportações PDF/Excel e rotula `"Minhas unidades delegadas"` (`tests/reference/readiness-hardening-03.12.test.ts` `5/5`).
5. **Scan ativo (`ascan`) do OWASP ZAP (`03.10`) — OPCIONAL / BLOQUEADO:** exige autorização específica e escopo restrito.
6. **`Leaked Password Protection` (HIBP Supabase Auth) — `N/A` Free-Tier:** compensado gratuitamente por `lib/security/password-policy.ts`, MFA TOTP (`aal2`), rate limiting distribuído e `FORCE RLS`.
