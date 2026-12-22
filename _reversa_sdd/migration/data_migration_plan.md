---
schemaVersion: 1
generatedAt: "2026-12-21T22:50:00-03:00"
reversa:
  version: "1.3.6"
kind: data_migration_plan
producedBy: designer
---

# Plano de Migração de Dados, Validação e Rollback — Contagem+

## 1. Origem e Triagem dos Dados

- **Incluídos na migração:**
  1. Backup unificado `schemaVersion = 2` (`lib/services/local-backup.ts`), contendo `DbData` (`stakes`, `units`, `members`, `sessions`, `records`, `families`, `groups`, `attendanceAdjustments`, `retroactivePermissions`, `unitProfiles`, `notifications`, `councilMeetings`, conferências etc.), `sacramentalMinutes` e `welcomeTemplates`.
  2. Exportação das chaves paralelas secundárias (se `DEC-05` = 1ª onda): `contagem_speaking_schedule_*`, `contagem_plus_missionary_guide_*`, `contagem_plus_guide_override_*`, `contagem_plus_stewardships_handbook_override_*`, `contagem_plus_notification_prefs_v1_*` e `contagem_unit_notification_prefs_v1:*`.
  3. Arquivos server-side locais (`.data/conference-forms.json`, `.data/uploads/*`, `.data/push-subscriptions.json`), caso existam em ambiente real.
- **Explicitamente EXCLUÍDOS (nunca migrar):**
  - `auth_user`, `contagem_stake_user` (sessões client-side).
  - `users`, `userAccounts.passwordHash`, `passwordResetTokens`, `userInvites` (hashes determinísticos e tokens legados — recriar contas via Supabase Auth + convite seguro).
  - `contagem_plus_reorg_lock`, chaves `__corrupted_backup`, `contagem_last_login_unit`, rascunhos temporários e `.data/.session-secret`.

## 2. Pipeline Determinístico de Migração (6 etapas)

1. **Backup e checkpoint prévio (`00.02`):** usuário exporta e valida manualmente o backup do `LocalStorage` real fora do workspace; snapshot `pg_dump` do Supabase antes de qualquer carga.
2. **Pré-validação offline:** executar `validateUnifiedBackupPayload`, `validateDbDataSnapshot` e `auditReferentialIntegrity` — abortar imediatamente se houver inconsistência crítica ou tamanho inválido.
3. **Dry-run em Preview (100% sintético):** executar o importador no ambiente Supabase Preview com massa sintética (incluindo 2 estacas, múltiplas unidades, grupos vinculados, atas, visitantes, transferências e conferências).
4. **Carga transacional em ordem topológica (Pais → Filhos)** com tabela/mapa `legacy_id → uuid`:
   1. `stakes`
   2. `units`, `stake_organizations`, `stake_council_schedules`, `stake_indicator_settings`, `stake_guide_overrides`
   3. `unit_profiles`, `unit_groups`, `welcome_member_templates`
   4. `members`, `member_unit_history`
   5. `unit_families`, `unit_family_members`, `unit_callings`, `stake_callings`, `stake_sumo_profiles`, `stake_assignments`
   6. `attendance_sessions` (resolvendo `roster_snapshot` e `identified_visitor_ids` de `legacy_id` para `uuid`), `attendance_records`, `attendance_adjustments`, `retroactive_permissions` (sem migrar tokens em texto puro)
   7. `sacramental_minutes`, `missionary_coordination_status`, `missionary_coordination_meetings`, `missionary_coordination_actions`
   8. `stake_council_meetings`, `stake_speaking_programs`, `stake_speaking_assignments`, `unit_conferences`, `stake_conferences`, `stake_conference_sessions`, `conference_assignments`, `conference_attendances`
   9. `conference_confirmation_forms` (upload das imagens em `conference-assets` com checagem magic bytes) e `conference_confirmation_responses`
   10. Provisionamento separado das contas no Supabase Auth + `user_profiles` + `user_unit_delegations` (e disparo de convite seguro de criação de senha).
5. **Reconciliação automática pós-carga:** relatório JSON redigido comparando origem × destino:
   - Contagem exata de registros por entidade;
   - Soma total de presenças (`present = true`), visitantes, reuniões `no_meeting` e atas por unidade;
   - Integridade de `roster_snapshot`, `member_name_snapshot` e `unit_history`;
   - **Tolerância zero:** qualquer divergência bloqueia o cutover.
6. **Validação de idempotência:** executar a mesma importação uma segunda vez no Preview e confirmar **`0` duplicatas** e mesmas contagens totais.

## 3. Critérios Go/No-Go e Rollback

- **GO para cutover:** reconciliação `100%` exata + testes RLS `100%` verdes + `test:logic` (`748/748`) + `test:reference` + E2E em Preview + aprovação explícita do proprietário.
- **NO-GO / Rollback imediato:**
  1. Manter `NEXT_PUBLIC_DATA_BACKEND=local` (ou reverter variável na Vercel) até estabilização completa.
  2. Restaurar snapshot `pg_dump` pré-carga no Supabase (em caso de carga parcial em Preview/Prod).
  3. Preservar o backup local original exportado do navegador intacto e fora do workspace por no mínimo 30 dias após o cutover confirmado.
  4. **Regra permanente:** nenhuma limpeza do `LocalStorage` do usuário é disparada automaticamente na transição.
