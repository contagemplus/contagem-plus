# Persistência e Migração de Registros — Etapa 02.05

Data: 21/12/2026  
Status: **Concluída e ensaiada com dados 100% sintéticos em PostgreSQL real isolado (`@electric-sql/pglite`). Importação de dados reais permanece BLOQUEADA até `00.02` (backup manual do navegador), provisionamento do Supabase Staging e aprovação explícita do responsável pelos dados.**  
Restrições respeitadas: **nenhum** backup real incluído no Git, **nenhum** dado real enviado a serviços/prompts, **nenhum** `git push` executado, origem preservada intacta.

---

## 1. Camada de Repositórios Dual-Backend (`lib/repositories/`)

- [types.ts](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/lib/repositories/types.ts) — `ConflictError` (`409` para OCC), `RepositoryError`, contratos assíncronos `UnitsRepository`, `MembersRepository`, `AttendanceRepository`, `SacramentalMinutesRepository` e `DataRepositories`.
- [mappers.ts](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/lib/repositories/mappers.ts) — mapeadores puros `snake_case` ↔ `camelCase`, normalização `DATE` (`YYYY-MM-DD`), `address` legado (string → `{ street }`) e preservação de snapshots.
- [local-repository.ts](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/lib/repositories/local-repository.ts) — adaptador sobre `db` (`lib/storage.ts`, `db.getMembers`, `db.saveSession`) e `SacramentalMinutesService`.
- [supabase-repository.ts](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/lib/repositories/supabase-repository.ts) — adaptador sobre `SupabaseClient` usando as RPCs transacionais `create_member_with_history` e `save_attendance_session_atomic`, traduzindo SQLSTATE `40001` em `ConflictError` (`409`) sem jamais contornar RLS.
- [index.ts](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/lib/repositories/index.ts) — `getRepositories()` alterna automaticamente entre `local` (padrão) e `supabase` (`NEXT_PUBLIC_DATA_BACKEND=supabase`).

---

## 2. Motor de Migração Idempotente, Sanitização e Reconciliação (`lib/migration/`)

- [types.ts](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/lib/migration/types.ts) — `MigrationBundleInput` (`schemaVersion = 2` + onda 1 `DEC-05`), `SqlExecutor`, `MigrationValidationError` e `ReconciliationMismatchError`.
- [sanitize-and-validate.ts](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/lib/migration/sanitize-and-validate.ts):
  - Valida JSON e limite `10 MB` (`validateUnifiedBackupPayload`), `schemaVersion >= 2`.
  - Remove profundamente (sem mutar a origem) chaves proibidas: `auth_user`, `contagem_stake_user`, `users`, `userAccounts`, `passwordHash`, `passwordResetTokens`, `userInvites`, `.session-secret`, `__corrupted_backup` e `contagem_plus_reorg_lock`.
  - Detecta `legacy_id` duplicado, duplicata `(unitId, sessionDate, groupId)`, `visitorsCount`/`numericCount`/`onlineCount` negativos, datas inválidas e qualquer FK órfã (`auditReferentialIntegrity` + membros/famílias/chamados/atas).
  - Normaliza formatos legados (`address` string → objeto, timestamps ISO → `DATE`) emitindo avisos explícitos.
- [reconcile.ts](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/lib/migration/reconcile.ts) — executada **antes do COMMIT** na mesma transação com tolerância zero:
  - `18` entidades com contagem exata origem × destino (`stakes`, `units`, `unit_profiles`, `unit_groups`, `members`, `member_unit_history`, `unit_families`, `unit_family_members`, `unit_callings`, `attendance_sessions`, `attendance_records`, `sacramental_minutes`, `welcome_member_templates`, `stake_guide_overrides`, `missionary_coordination_meetings`, `missionary_coordination_actions`, `stake_council_meetings`, `stake_speaking_programs`).
  - Totais agregados (`totalPresent`, `totalAbsent`, `totalVisitors`, `totalNoMeeting`, `totalRosterSnapshotItems`).
  - Amostras determinísticas (`member_name_snapshot`, `birth_date`, `unit_history`, `sacramental_minutes.content`) e checagem de **0** colunas de senha/hash em `public.*`.
- [postgres-importer.ts](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/lib/migration/postgres-importer.ts) — carga em transação única em ordem topológica (Pais → Filhos) com `ON CONFLICT` idempotente, tradução de `roster_snapshot`/`identified_visitor_ids` de `legacy_id` → `uuid` e suporte a `injectFailureAtStep` para teste real de rollback.

---

## 3. Evidências do ensaio sintético (`tests/db/migration-rehearsal-02.05.test.ts`)

| Cenário testado (PostgreSQL real via PGlite) | Resultado |
| --- | --- |
| 1. Carga sintética completa + descarte de `auth_user`/`passwordHash`/`userAccounts` + reconciliação + origem intacta | **`PASS`** (`matched: true`, `mismatches: []`, `deepEqual` preservado) |
| 2. Importação repetida (2ª e 3ª execuções) | **`PASS`** (`0` duplicatas, mesmos UUIDs/mapas, `15/15` tabelas com contagem exata) |
| 3. JSON malformado, `legacy_id` duplicado, sessão duplicada, `visitorsCount < 0`, FK órfã | **`PASS`** (`MigrationValidationError`, `0` linhas gravadas) |
| 4. Falha parcial injetada em `attendance_records` | **`PASS`** (**ROLLBACK integral**, `0` linhas em todas as tabelas) |
| 5. Paridade analítica origem × PostgreSQL migrado via mappers | **`PASS`** (`0` divergência em presentes, visitantes, `no_meeting` e taxa) |
| 6. `LocalRepository` padrão + tradução OCC `40001` → `ConflictError (409)` | **`PASS`** |

### Validação geral

| Comando | Resultado |
| --- | --- |
| `npm run test:db` (`02.03` + `02.05`) | **`12/12`** (`2` suítes, `0` falhas) |
| `npx tsc --noEmit` | **`0` erros** |
| `npm run lint` | **`0` erros / `10` avisos** pré-existentes |
| `npm run test:reference` | **`67/67`** (`13` suítes, `0` falhas) |
| `npm run test:logic` | **`748/748`** (`120` suítes, `0` falhas) |
| `npm run build` (`NODE_ENV=production`) | **`78/78` páginas** + `ƒ Proxy (Middleware)` |
| `opengrep scan` (6 regras `ERROR`, 0 exclusões) | **`exit 0`** (`694` arquivos, `no findings`) |
| `gitleaks dir` / `gitleaks git` | **`exit 0`** (`no leaks found`) |
| `npm audit --omit=dev --audit-level=high` | **`0` vulnerabilidades** |

---

## 4. Checklist obrigatório antes de qualquer importação REAL

1. **`00.02` concluído pelo usuário:** backup manual do `LocalStorage` (`contagem_plus_data_v3`) validado em perfil isolado e guardado **fora** do workspace/Git.
2. **Ambiente Supabase Staging provisionado** com migrations `02.03` aplicadas e `supabase db advisors` limpo.
3. **Snapshot `pg_dump` pré-carga** do banco destino.
4. **Dry-run aprovado** + **autorização explícita** do responsável pelos dados.
5. **Reconciliação `matched: true`** (tolerância zero) antes de alterar `NEXT_PUBLIC_DATA_BACKEND=supabase`.

---

## 5. Runbook do Operador — Importador Reutilizável V4 (`02.05` → `04.02`)

O script [migrate-local-to-supabase.ts](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/scripts/migrate-local-to-supabase.ts) (apoiado em [cli-runner.ts](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/lib/migration/cli-runner.ts)) deve ser executado **exclusivamente pelo responsável autorizado, fora do workspace acessível à IA**.

1. **Pré-requisitos fora da IA:**
   - Aprovação formal de `04.01` e autorização do responsável pelos dados.
   - Arquivo de origem JSON guardado fora do Git/workspace; origem preservada intacta (somente leitura).
   - Snapshot `pg_dump` do banco de destino antes de qualquer escrita.
   - Driver `pg` disponível apenas no ambiente isolado do operador (`npm install --no-save pg`).
2. **Variáveis de ambiente em memória no terminal seguro** (nunca passar `--db-url`/`--password`/`--token` na CLI):
   - `SUPABASE_DB_URL` (`postgresql://...`, SSL verificado automaticamente para hosts não locais).
   - `MIGRATION_TARGET_REF` (`<project_ref>` exato do projeto destino).
3. **Passo A — Dry-run obrigatório (sem escrita; executa carga + reconciliação + `ROLLBACK` real):**
   ```bash
   node --import tsx scripts/migrate-local-to-supabase.ts \
     --input "<caminho-externo>/backup.json" \
     --dry-run \
     --confirm-target "<project_ref>" \
     --report "<caminho-externo>/relatorio-dry-run.json"
   ```
   Revise o relatório agregado (sem nomes, telefones, notas, `idMaps` ou credenciais) e confirme `status: "ok"`, `mismatches: []` e contagens esperadas.
4. **Passo B — Aplicação real (somente após aprovação do dry-run e janela sem gravações concorrentes):**
   ```bash
   node --import tsx scripts/migrate-local-to-supabase.ts \
     --input "<caminho-externo>/backup.json" \
     --apply \
     --confirm-target "<project_ref>" \
     --report "<caminho-externo>/relatorio-apply.json"
   ```
5. **Rollback:** em caso de erro ou divergência de reconciliação, a transação sofre `ROLLBACK` automático. Após `COMMIT`, restaure o snapshot `pg_dump` pré-carga.

**Reversão local desta etapa:** `git reset --hard checkpoint-02.05-pre-persistence` (ou `git revert <commit>`).
