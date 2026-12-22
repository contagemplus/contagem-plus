# Fechamento local e prontidão para migração — Etapa 01.14

Data: 21/12/2026  
Referência de código: pós-commit `885460c` (tag pré-fechamento: `checkpoint-01.14-pre-close`).  
Restrição respeitada: **nenhum** envio ao GitHub (`git push`), **nenhum** recurso criado em Supabase/Vercel e **nenhum** valor real ou segredo incluído neste documento.

---

## 1. Resumo da Fase `01-LocalStorage` (`01.01`–`01.13`)

| Etapa | Commit | Entrega principal |
| --- | --- | --- |
| `01.01` | `51b22e5` | Engenharia reversa completa (`_reversa_sdd/`: 27 units, OpenAPI 9/9, 8/8 perguntas) |
| `01.02` | `d9f162b` | Baseline de testes de referência e diagnóstico inicial |
| `01.03` | `b03343f` | Auditoria Bug Hunter e correção de 17 grupos `REAL_BUG` |
| `01.04` | `d68b220` | Refatoração `untangle-codebase` (SCCs `3 → 0`, `lib/storage/*`, serviços desacoplados) |
| `01.05` | `1d2fb02` | Regressões pós-refatoração e responsividade mobile `17 × 4` |
| `01.06` | `7355c18` | UI/UX MD3, tipografia, acessibilidade de lista e retorno de rolagem |
| `01.07` | `a78eb6a` | Skeletons, estados de erro/vazio, anti-duplicação e CLS |
| `01.08` | `5cefc5f` | Performance (fontes `-85%`, índices O(1) em `storage.ts`, code splitting) |
| `01.09` | `7aeb0af` | Responsividade `9 × 8` viewports, foco, ARIA, landmarks e `dvh` |
| `01.10` | `c390572` | Integridade `LocalStorage`, quarentena JSON, OCC em atas e backup unificado v2 |
| `01.11` | `99c1b71` | PWA offline-safe (`sw.js v4`), `manifest.json`, `offline.html` e rascunho de frequência |
| `01.12` | `a5b2f4b` | Auditoria automatizada (`Gitleaks 8.30.1`, `Opengrep 2.1.0`, `ZAP 2.17.1` passivo, `npm audit 49→5` com `0` críticas), headers/CSP e CSPRNG |
| `01.13` | `1131a76`, `885460c` | Limpeza (`224→0` rastreados ignorados, `-55,3%` tamanho rastreado), `.vercelignore`, `.gitignore`, correção `@react-pdf/hyphenate@0.1.1` no lockfile, `npm ci` limpo e ausência comprovada de `devIndicators` em produção |

---

## 2. Inventário completo de chaves e armazenamento local (sem valores reais)

### 2.1 Migrar para Supabase (`02.03` / `02.05`)

| Chave / Arquivo | Origem | Estrutura / Conteúdo (somente esquema) | Observação de migração |
| --- | --- | --- | --- |
| `contagem_plus_data_v3` | `lib/storage/keys.ts` (`DB_KEY`) | `DbData`: `stakes`, `units`, `members`, `sessions`, `records`, `families`, `groups`, `attendanceAdjustments`, `retroactivePermissions`, `unitProfiles`, `notifications`, `councilMeetings`, `conferences`, etc. | **Não migrar** `users`/`userAccounts`/`passwordResetTokens`/`userInvites` com hashes legados; recriar via Supabase Auth (`02.04`) |
| `contagem_atas_sacramentais` | `lib/storage/keys.ts` | Array de `SacramentalMeetingRecord` (com `_version`, `updatedAt`) | Já incluída no backup unificado `schemaVersion = 2` (`01.10`) |
| `contagem_welcome_templates` | `lib/storage/keys.ts` | Templates de boas-vindas por unidade | Já incluída no backup unificado `schemaVersion = 2` (`01.10`) |
| `contagem_speaking_schedule_{stakeId}_{year}_{month}` | `lib/services/stake-schedules.ts` | Escala mensal de discursantes da estaca | Chave paralela fora de `DbData` |
| `contagem_plus_missionary_guide_{stakeId}` | `lib/services/stake-missionary-guide.ts` | Customizações do guia missionário da estaca | Chave paralela fora de `DbData` |
| `contagem_plus_guide_override_{stakeId}` | `lib/services/stake-sumo-guide.ts` | Overrides de tópicos do guia do Sumo Conselho | Chave paralela fora de `DbData` |
| `contagem_plus_stewardships_handbook_override_{stakeId}` | `lib/services/stake-stewardships-handbook.ts` | Overrides do manual de mordomias da estaca | Chave paralela fora de `DbData` |
| `contagem_plus_notification_prefs_v1_{...}` | `lib/services/notification-preferences.ts` | Preferências de notificação da estaca | Mapear para tabela de preferências por usuário/escopo |
| `contagem_unit_notification_prefs_v1:{unitId}` | `lib/storage/keys.ts` | Preferências de notificação da unidade | Mapear para tabela de preferências por unidade/usuário |
| `.data/conference-forms.json` | `lib/server/conference-forms-store.ts` | Formulários públicos de conferência e respostas | Migrar para tabelas Postgres com RLS e projeção pública |
| `.data/uploads/*` | `lib/server/conference-forms-store.ts` | Imagens JPG/PNG/WebP enviadas (validadas por magic bytes) | Migrar para Supabase Storage com bucket/políticas |
| `.data/push-subscriptions.json` | `lib/server/push-subscriptions-store.ts` | Endpoints Web Push (`p256dh`, `auth`, `scope`, `userId`) | Migrar para tabela vinculada ao `auth.uid()` |

### 2.2 Manter somente no dispositivo (efêmeros, UX e cache)

| Chave / Storage | Origem | Finalidade |
| --- | --- | --- |
| `contagem_last_login_unit` | `localStorage` | Lembrar último identificador da unidade no formulário de login |
| `contagem_plus_attendance_draft_v1:{unit}:{mode}:{id}` | `localStorage` | Rascunho temporário de frequência (TTL 24h, limpo em save/descarte) |
| `contagem_plus_guide_draft_{topicId}` / `contagem_plus_guide_history_{topicId}` | `localStorage` | Rascunho/histórico local de edição de tópicos do guia |
| `contagem_unit_notified_v1:*` e chaves de `StakeSundayCompletionNotifier` | `localStorage` | Flags locais para não duplicar avisos já exibidos |
| `contagem_atas_demo_seeded_v1_*` | `localStorage` | Flag de seed local de demonstração |
| `contagem_push_subscription_v1` | `localStorage` | Cache local da inscrição push do navegador |
| `contagem_unidades_confirmed`, `contagem_chunk_reload`, chaves de scroll (`useListScrollRestoration`) | `sessionStorage` | Estado efêmero da aba (recarregamento, rolagem, confirmação visual) |
| `contagem-plus-static-v4`, `contagem-plus-shell-v4` | `Cache Storage` | Assets imutáveis `/_next/static/*`, ícones, `offline.html` e app shells `"use client"` (zero dados pessoais, zero `/api/*`, zero rotas de token) |

### 2.3 NUNCA migrar / descartar ou substituir na Fase `02`

| Chave / Arquivo | Motivo |
| --- | --- |
| `auth_user`, `contagem_stake_user` | Sessão local client-trusted — será substituída por sessão JWT HttpOnly/SSR do Supabase Auth |
| `userAccounts.passwordHash`, `passwordResetTokens`, `userInvites` | Hash determinístico e tokens locais sem segurança de produção — contas devem ser provisionadas/ativadas no Supabase Auth |
| `contagem_plus_reorg_lock` | Lock local de aba para reorganização de unidades — será substituído por transação SQL/RPC |
| `contagem_plus_data_v3__corrupted_backup`, `contagem_atas_sacramentais__corrupted_backup` | Quarentena local de recuperação em caso de JSON corrompido |
| `.data/.session-secret` | Segredo HMAC efêmero local — nunca versionar nem migrar; usar variáveis de ambiente seguras no Preview/produção |

---

## 3. Contratos de persistência, identificadores e riscos de migração

- **Abstração de driver:** `lib/storage/persistence-driver.ts` (`StorageDriver`) já isola leitura/escrita síncrona em `LocalStorage`/`sessionStorage`; a Fase `02` deverá introduzir camada assíncrona (repositórios/Supabase + fila offline) mantendo contratos de domínio tipados em `lib/types.ts`.
- **Integridade e backup:** `lib/storage/validation.ts` (`validateDbDataSnapshot`, `auditReferentialIntegrity`, quarentena) e `lib/services/local-backup.ts` (`BACKUP_SCHEMA_VERSION = 2`, limite 10 MB, omissão de contas/tokens) servem como formato de entrada seguro para o importador da Fase `02.05`.
- **Concorrência local (OCC):** `lib/services/sacramental-minutes.ts` mantém `_version`, `expectedVersion` e `expectedUpdatedAt` com listener `storage`. Na migração SQL, mapear para coluna `version` / `updated_at` com checagem atômica (`UPDATE ... WHERE version = $expected`).
- **Identificadores atuais:** IDs textuais prefixados (`stake_*`, `unit_*`, `m_*`, `s_*`, `fam_*`, `grp_*`, `cresp_*`, `perm_*`, `rst_*`, `inv_*`, `acc_*`). **Risco de migração:** manter mapeamento determinístico `legacy_id → uuid` durante importação para não quebrar `AttendanceRecord.memberId`, `rosterSnapshot`, `identifiedVisitorIds` e `unitDirectorySnapshot` históricos.
- **Privacidade/LGPD:** notas de coordenação missionária (`coordinationNotes`, `friendInfo.notes`), dados de frequência e informações pessoais de membros exigem RLS estrito por `unit_id` e papel (nunca enviar notas sensíveis em backups públicos ou payloads de UI fora do escopo autorizado).

---

## 4. Dependências diretas do navegador a desacoplar na Fase `02`

- `window.localStorage` / `window.sessionStorage` (leitura síncrona no render de várias telas `"use client"`).
- Evento `storage` entre abas (`sacramental-minutes.ts`, notifiers).
- `CustomEvent('contagem_storage_error')` e eventos de atualização de guias (`contagem_plus_missionary_guide_updated`, `contagem_plus_stewardships_handbook_updated`).
- `navigator.onLine`, `navigator.serviceWorker` e `Cache Storage` (`PwaLifecycleBar.tsx`, `auth-provider.tsx`, `app/layout.tsx`).
- `Blob` / `URL.createObjectURL` para exportação PDF/Excel no cliente e `window.history.pushState` para guardas de navegação em `frequencia/[id]/page.tsx`.

---

## 5. Re-verificação de segurança pós-01.13 e evidências finais

Executado após a limpeza `01.13` (`885460c`) com binários SHA-256 verificados fora do workspace:

- **Regras de exclusão e higiene:** `TRACKED_GENERATED_COUNT=0`, `TRACKED_BUT_GITIGNORED=0`.
- **Gitleaks `8.30.1` (`--redact`):** `dir` (`9,72 MB`) = `12` (12 fixtures sintéticos em testes unitários, `0` segredos reais); `git` (`30` commits, `20,07 MB`) = `14` (`2` falsos positivos `.agents/` + `12` fixtures sintéticos, **`0` segredos reais**).
- **Opengrep `2.1.0`:** `672` arquivos rastreados, `40` findings (inalterado vs pós-`01.12`), **`0` erros**, **`0` regressões**.
- **`npm audit`:** total **`5`** (`0` críticas, `2` altas, `3` moderadas), produção **`3`** (`0` críticas, `2` altas, `1` moderada) — mesmas residuais documentadas em `01.12` (`exceljs@4.4.0`, `@tailwindcss/typography`).
- **OWASP ZAP `2.17.1` (somente passivo, 12 rotas locais):** `High: 0`, `Low: 0`, `#10020: 0`, `#10038: 0`, `#10037: 0`; residuais documentados `#10055` (`8` script + `8` style) e `#90003` (`14`).
- **Gates finais:** `tsc --noEmit` (**0 erros**), `lint` (**0 erros / 10 avisos** pré-existentes), `test:reference` (**53/53**, 10 suítes), `test:logic` (**748/748**, 120 suítes), `build` (**72/72**), `test:e2e:local` (**4/4**), `browser-pwa-offline-01.11.mjs` (**5/5**).
- **Backup e reversão:** tag estável `checkpoint-01.14-local-final` + `git bundle` externo verificado em `%LOCALAPPDATA%\contagem-plus-backup-fora-do-workspace\git-bundle-checkpoint-01.14-local-final.bundle`.

---

## 6. Diagnóstico de Prontidão

- **Para iniciar `02.01 — Plano de migração com Reversa`: ✅ PRONTO (GO).**
  - Base local limpa, reprodutível (`npm ci` + `next build` limpo), testada (`801` testes automatizados + `9` cenários reais de navegador), sem segredos no Git, sem arquivos gerados rastreados, com `.gitignore`/`.vercelignore` auditados e especificações Reversa atualizadas.
- **Para publicação direta em produção pública (sem Fase `02`): ⛔ BLOQUEADO.**
  - Motivo: autenticação client-side (`auth_user`, `hashPassword` determinístico), `/api/conference-forms/session` client-trusted, `/api/notifications/push/subscribe` sem auth server-side, ausência de RLS/banco relacional e persistência em filesystem efêmero `.data/` + `Map` em memória. Publicação pública segura somente após concluir `02.03`–`02.08` (e revalidar `03.x`).
- **Pendência manual do usuário (`00.02`):** executar e validar o backup/restauração manual do `LocalStorage` real do navegador conforme [guia-backup-e-restauracao-local.md](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/docs/guia-backup-e-restauracao-local.md) antes da migração real de dados em `02.05`.
