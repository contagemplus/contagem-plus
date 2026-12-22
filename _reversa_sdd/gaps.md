# Lacunas e Decisões — Contagem+

> Atualizado no fechamento da Fase `01-LocalStorage` (etapa `01.14`, referência pós-commit `885460c` | `2026-12-21`)
> Nível de documentação: `completo`

---

## 1. Decisões de Produto Validadas pelo Stakeholder (8/8)

Todas as `8` perguntas de validação em [`_reversa_sdd/questions.md`](_reversa_sdd/questions.md) foram respondidas. Situação atual após a Fase `01`:

1. **Autosave na chamada dominical (`frequencia-visitantes-e-rascunhos`)** — **Concluído localmente (`01.11`, `99c1b71`)** via `lib/storage/attendance-draft.ts` (`contagem_plus_attendance_draft_v1:*`, TTL 24h, auto-save 200ms, flush em `pagehide`/`beforeunload`, restauração pós-recarga e limpeza em save/descarte). Sincronização remota pendente da Fase `02`.
2. **Expiração de `RetroactivePermission` (`frequencia-visitantes-e-rascunhos`)** — **Concluído localmente (`01.03` + hardening CSPRNG `01.12`)**: expiração automática após **48 horas** e invalidação imediata ao marcar `'used'`; token migrado para 128 bits via `crypto.getRandomValues`. Reforço server-side permanece alvo de `02.04`.
3. **Consolidação de atas sacramentais no backup único e proteção em edição simultânea (`atas-sacramentais` / `persistencia-e-servicos`)** — **Concluído localmente (`01.10`, `c390572`)**: `contagem_atas_sacramentais` e `contagem_welcome_templates` integrados ao backup unificado `schemaVersion = 2` (`lib/services/local-backup.ts`) + controle de concorrência otimista (`_version`, `expectedVersion`, `expectedUpdatedAt`) e listener `storage` em `lib/services/sacramental-minutes.ts`. Persistência relacional e lock transacional server-side permanecem alvo de `02.03`/`02.05`/`02.07`.
4. **Permanência de sessão na tela de login (`auth-e-acesso`)** — **Pendente (Fase `02.04`)**: criar opção explícita no login para permanecer conectado ou não no dispositivo, junto da migração para Supabase Auth.
5. **Autocomplete público de conferências (`conferencias-e-formularios-publicos`)** — **Mantido conforme decisão**: `GET /api/conference-forms/[token]/members` habilitado com projeção mínima `{ ref, fullName }`, rate limit e `Cache-Control: no-store`.
6. **Web Push com aplicativo fechado (`notificacoes-e-pwa`)** — **Pendente (Fase `02.x`/`03.x`)**: disparo agendado server-side (cron/Edge Function) e correção do vínculo `scope`/`userId` em `public/sw.js`.
7. **Arquivamento de saída externa e fonte única de chamados (`membros-familias-e-chamados`)** — **Pendente (Fase `02.03`)**: arquivar saída externa preservando `AttendanceRecord` sem exclusão física e adotar `UnitCalling` como única fonte de verdade derivando `UnitProfile.leadership`.
8. **Retenção histórica e RLS de notas missionárias (`coordenacao-missionaria`)** — **Pendente (Fase `02.03`)**: manter `coordinationNotes` e `friendInfo.notes` no histórico sem expurgo automático, com isolamento rigoroso por `unit_id` e perfis autorizados via RLS.

---

## 2. Decisões Pendentes de Validação Humana (0/8)

Nenhuma decisão de produto/negócio pendente em [`_reversa_sdd/questions.md`](_reversa_sdd/questions.md).

---

## 3. Dívidas Arquiteturais e de Segurança Confirmadas (Bloqueadores para Produção Pública)

As entregas `01.10`–`01.12` reduziram riscos locais (quarentena de JSON corrompido, OCC em atas, backup unificado `schemaVersion = 2` omitindo contas/tokens, Service Worker `v4` offline-safe, CSPRNG em tokens, CSP/headers HTTP, `poweredByHeader: false`, anti-SSRF/CSRF/rate-limit em `push/subscribe`, `npm audit` de `49 → 5` com **`0` críticas** e `0` segredos reais no Git).

Contudo, **limitações inerentes ao `LocalStorage` não substituem controles efetivos de autorização**. Os itens abaixo permanecem **bloqueadores de publicação em produção pública** até a conclusão da Fase `02`:

1. **Ausência de banco relacional e limite de `~5MB` no `LocalStorage`**
   - Ainda não há cliente `@supabase/supabase-js`, schema SQL ou migrations; risco de `QuotaExceededError` e ITP de ~7 dias no Safari iOS fora da Tela de Início.
   - **Etapa alvo:** `02.03` (Esquema e RLS) e `02.05` (Persistência e migração de dados).

2. **Autenticação client-side sem validação real em servidor**
   - `auth_user` em `LocalStorage` e `hashPassword` determinístico em `lib/services/account-management.ts` não oferecem segurança criptográfica de produção.
   - **Etapa alvo:** `02.04` (Autenticação e autorização).

3. **Emissão client-trusted de `cf_admin_session` em `/api/conference-forms/session`**
   - Confia em `{ userId, role }` enviados pelo cliente por inexistência de tabela server-side de usuários/sessões.
   - **Etapa alvo:** `02.04` (validar via sessão JWT Supabase Auth).

4. **Endpoint `/api/notifications/push/subscribe` sem autenticação server-side**
   - Embora endurecido em `01.12` (anti-SSRF, `sec-fetch-site`, rate limit, limites e `no-store`), `POST`/`DELETE` ainda não validam sessão autenticada do `userId` informado e `GET` retorna `subscriptionsCount`.
   - **Etapa alvo:** `02.04` / `02.05`.

5. **Persistência server-side em `.data/` e rate limiter em memória**
   - `.data/conference-forms.json`, `.data/uploads/`, `.data/.session-secret` e `.data/push-subscriptions.json`, além do `Map` em memória de `checkRateLimit`, são incompatíveis com múltiplas instâncias e deploys efêmeros em Vercel Serverless.
   - **Etapa alvo:** `02.05` e `02.08` (Vercel Preview e hardening).

6. **Fragmentação residual de chaves locais fora de `DbData`**
   - `contagem_atas_sacramentais` e `contagem_welcome_templates` já entram no backup unificado (`01.10`), mas escalas (`contagem_speaking_schedule_*`), overrides de guias/mordomias e preferências de notificação ainda vivem em chaves paralelas até a migração relacional.
   - **Etapa alvo:** `02.03` / `02.05`.

7. **Trade-offs de CSP e dependências transitivas residuais (`01.12`)**
   - CSP usa `'unsafe-inline'` (exigido pelo script inline do SW e hidratação Next.js local) e `Material Symbols Outlined` via Google Fonts impede SRI fixo (`#90003`); `5` vulnerabilidades transitivas residuais (`exceljs@4.4.0` e `@tailwindcss/typography`, `0` críticas).
   - **Etapa alvo:** `02.08` / `03.07` / `03.10`.
