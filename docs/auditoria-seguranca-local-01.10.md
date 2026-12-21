# Auditoria de Integridade, Privacidade e Segurança Local — Etapa 01.10

- **Data:** 2026-12-21
- **Baseline de rollback:** tag `checkpoint-01.10-pre-security` (`7aeb0af`)
- **Escopo:** integridade de esquema/versionamento do `LocalStorage`, recuperação de JSON corrompido, proteção de quota, concorrência entre abas (OCC), backup operacional unificado sem credenciais, validação de uploads e formulários públicos, neutralização de fórmulas Excel e varredura estática de XSS/segredos/logs sensíveis.

## 1. Melhorias de Integridade, Recuperação e Segurança Implementadas

1. **Validação estrutural e auditoria referencial somente leitura (`lib/storage/validation.ts`)**
   - `validateDbDataSnapshot()` valida objeto raiz e coleções essenciais (`stakes`, `units`, `members`, `sessions`, `records`) antes de restauração.
   - `auditReferentialIntegrity()` audita (sem mutar ou apagar dados) registros órfãos (`sessionId`/`memberId`), sessões órfãs (`unitId`), escopos duplicados (`unitId::groupId::sessionDate`), IDs de membros duplicados e `assignedGroupId` órfãos.
2. **Recuperação segura de corrupção e OCC em `lib/storage.ts`**
   - `get data()` protege `JSON.parse` e rejeita raízes inválidas; em caso de corrupção, preserva o conteúdo bruto em `contagem_plus_data_v3__corrupted_backup`, emite evento `contagem_storage_error` e **não sobrescreve** a chave original com seed automático.
   - `restoreRawData()` valida o snapshot com `validateDbDataSnapshot()` antes de clonar, migrar e gravar (rejeitando entradas inválidas sem alterar dados atuais).
   - `set data()` verifica versão mais nova em `localStorage` e registra aviso conciso `CONCURRENCY_CONFLICT` sem expor dados sensíveis.
3. **OCC, sincronização entre abas e tratamento de quota em `lib/services/sacramental-minutes.ts`**
   - Adicionado `_version?: number` em `SacramentalMeetingRecord` (`lib/types.ts`).
   - `SacramentalMinutesService.save(record, { expectedVersion, expectedUpdatedAt })` aplica controle de concorrência otimista (`CONCURRENCY_CONFLICT`), incrementa `_version`, dispara `contagem_storage_error` em falhas de gravação (`QuotaExceededError`) e invalida cache via listener `storage` entre abas.
   - JSON corrompido em `contagem_atas_sacramentais` é colocado em quarentena em `contagem_atas_sacramentais__corrupted_backup` com evento `contagem_storage_error`.
   - `WelcomeMemberTemplatesService` ganhou `getAllForUnits()` com validação de formato e propagação de erro de escrita.
4. **Backup operacional unificado sem credenciais (`lib/services/local-backup.ts`)**
   - `buildStakeUnifiedBackup(stakeId)` consolida `schemaVersion: 2`, `units`, `groups`, `unitProfiles`, `members`, `families`, `unitCallings`, `sessions`, `records`, `sacramentalMinutes`, `welcomeTemplates` e `integritySummary` filtrados pela Estaca.
   - Omite explicitamente `users`, `userAccounts`, `userInvites` e `passwordResetTokens` (sem hashes nem tokens de redefinição em backups operacionais).
   - `validateUnifiedBackupPayload()` valida limite de `10 MB`, JSON válido, `schemaVersion` e coleções obrigatórias.
   - `/estaca/gestao/base-dados` (`handleExportBackup`) passou a exportar o backup unificado.
5. **Uploads, formulários públicos e exportação Excel**
   - `app/api/conference-forms/upload/route.ts`: rejeita strings base64 acima do limite (`Math.ceil(MAX_UPLOAD_BYTES * 1.4)`) **antes** do regex e alocação de `Buffer`; validação de magic bytes (JPG/PNG/WebP) bloqueia SVG, ZIP, HTML e path traversal.
   - `lib/services/conference-confirmation-forms.ts`: limites explícitos em `validateConferenceFormSubmission` (`<= 160` chars nome, `<= 500` chars texto curto, `<= 2000` chars `paragraph`, `<= 30` opções e `<= 200` chars por opção em `multiple_choice`).
   - `lib/export/attendance-excel.ts`: `sanitizeExcelString` aplicado a todas as células textuais originadas do usuário (`unitName`, `notes`, nomes, organizações, contextos, telefones e `howMet`) contra injeção de fórmulas (`=`, `+`, `-`, `@`, `\t`, `\r`).

## 2. Verificações Estáticas de XSS, Segredos e Logs

- **Scanners externos (`Gitleaks` e `Opengrep`):** os binários registrados em `00.01` **não estão instalados** sob `%LOCALAPPDATA%\contagem-tools\` no perfil Windows atual (`vinic`). A execução oficial de Gitleaks e Opengrep permanece pendente para instalação/rodada na etapa **`01.12 — Auditoria automatizada de segurança local`**.
- **Verificação estática nativa executada em `tests/reference/security-integrity-01.10.test.ts`:**
  - `0` ocorrências de `innerHTML`, `outerHTML`, `document.write`, `eval(`, `new Function` ou `javascript:` em `app/`, `components/` e `lib/`.
  - `dangerouslySetInnerHTML` restrito exclusivamente ao bootstrap inline em `app/layout.tsx`.
  - `0` padrões de segredos hardcoded (`AKIA...`, `ghp_...`, `sk-...`, chaves privadas PEM, JWTs `eyJ...`).
  - `0` logs `console.log`/`info`/`warn`/`debug` expondo senha, token, telefone, segredo ou notas em `app/`, `components/` e `lib/`.

## 3. Riscos Que Somente a Migração (Fase `02`) Resolve

Estes itens **não podem ser resolvidos apenas com `LocalStorage`** e não foram mascarados com soluções fictícias:

1. **Autenticação client-side (`auth_user`) e `hashPassword` determinístico:** `LocalStorage` não é controle de acesso real; exige Supabase Auth + JWT server-side (`02.04`).
2. **Emissão client-trusted de `cf_admin_session` em `/api/conference-forms/session`:** exige validação contra sessão autenticada no servidor (`02.04`).
3. **Endpoint `/api/notifications/push/subscribe` sem autenticação server-side e `GET` público:** exige sessão JWT e autorização por `userId` (`02.04`/`02.05`).
4. **Persistência em `.data/` local e rate limiter em memória:** incompatíveis com múltiplas instâncias/serverless (`02.05`/`02.08`).
5. **Cota prática de ~5 MB do `localStorage`:** confirmada em `01.08` ao atingir `QuotaExceededError` com ~30 mil registros completos (`02.03`/`02.05`).
6. **`MANUAL_REVIEW` de visibilidade em tela em `/estaca/dados` para Sumo Conselheiro:** exportações já respeitam escopo delegado; o isolamento definitivo deve ser aplicado via RLS (`02.03`).
