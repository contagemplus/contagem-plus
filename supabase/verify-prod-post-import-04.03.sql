-- Contagem+ — Verificador somente-leitura pós-importação da Etapa 04.03
-- Uso: execute no SQL Editor do projeto de Produção (`contagem-plus-prod`) fora do alcance da IA.
-- Pode ser executado:
--   (a) agora, sobre o estado limpo pós-04.02 (1 estaca + 1 admin oculto);
--   (b) novamente logo após importar as planilhas reais das alas pela tela do app (antes de convidar outros líderes).
-- Retorno: JSON agregado SEM dados pessoais (PII), SEM e-mails, SEM nomes e SEM UUIDs.
-- Critério de aprovação 04.03: "all_checks_ok": true.

WITH schema_and_rls AS (
  SELECT
    (SELECT count(*)::int FROM pg_tables WHERE schemaname = 'public') AS public_tables,
    (SELECT count(*)::int
       FROM pg_class c
       JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity) AS tables_without_rls,
    (SELECT count(*)::int
       FROM pg_class c
       JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relforcerowsecurity) AS tables_without_force_rls,
    (SELECT count(*)::int
       FROM information_schema.role_table_grants
      WHERE grantee = 'anon' AND table_schema = 'public') AS anon_public_table_grants,
    (SELECT count(*)::int
       FROM pg_class c
       JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind IN ('v', 'm')) AS public_views_total,
    (SELECT count(*)::int
       FROM pg_class c
       JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relkind IN ('v', 'm')
        AND NOT coalesce(
          'security_invoker=true' = ANY(c.reloptions)
          OR 'security_invoker=on' = ANY(c.reloptions),
          false
        )) AS views_without_security_invoker,
    (SELECT count(*)::int
       FROM pg_class c
       JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relkind IN ('v', 'm')
        AND has_table_privilege('anon', c.oid, 'SELECT')) AS views_readable_by_anon,
    (SELECT count(*)::int
       FROM pg_proc p
       JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'
        AND p.prosecdef
        AND p.proname <> 'rls_auto_enable') AS public_custom_security_definer_funcs,
    (SELECT count(*)::int
       FROM pg_proc p
       JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'
        AND has_function_privilege('anon', p.oid, 'EXECUTE')) AS public_funcs_executable_by_anon,
    (SELECT count(*)::int
       FROM pg_proc p
       JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'private' AND p.prosecdef) AS private_security_definer_funcs,
    (SELECT count(*)::int
       FROM pg_proc p
       JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'private'
        AND p.prosecdef
        AND NOT EXISTS (
          SELECT 1
            FROM unnest(coalesce(p.proconfig, ARRAY[]::text[])) AS cfg
           WHERE cfg = 'search_path=""' OR cfg = 'search_path='
        )) AS private_secdef_without_empty_search_path,
    (SELECT count(*)::int
       FROM pg_proc p
       JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'private'
        AND p.prosecdef
        AND has_function_privilege('anon', p.oid, 'EXECUTE')) AS private_secdef_executable_by_anon,
    EXISTS (
      SELECT 1
        FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name = 'user_profiles'
         AND column_name = 'is_system_admin'
    ) AS hidden_system_admin_column_exists,
    EXISTS (
      SELECT 1
        FROM pg_policies
       WHERE schemaname = 'public'
         AND tablename = 'user_profiles'
         AND policyname = 'user_profiles_select'
         AND coalesce(qual, '') ILIKE '%is_system_admin%'
    ) AS user_profiles_rls_hides_system_admin,
    EXISTS (
      SELECT 1
        FROM storage.buckets
       WHERE id = 'conference-assets'
         AND public = false
         AND file_size_limit = 1572864
    ) AS conference_assets_bucket_private_ok,
    (SELECT count(*)::int
       FROM pg_policies
      WHERE schemaname = 'storage'
        AND tablename = 'objects'
        AND policyname LIKE 'conference_assets_%') AS conference_assets_policies
),
entity_counts AS (
  SELECT
    (SELECT count(*)::int FROM auth.users) AS auth_users,
    (SELECT count(*)::int FROM public.user_profiles) AS user_profiles,
    (SELECT count(*)::int FROM public.user_profiles WHERE is_system_admin = true) AS system_admins,
    (SELECT count(*)::int FROM public.user_profiles WHERE is_system_admin = false) AS visible_leader_accounts,
    (SELECT count(*)::int FROM public.stakes) AS stakes,
    (SELECT count(*)::int FROM public.stakes WHERE status = 'active') AS active_stakes,
    (SELECT count(*)::int FROM public.units) AS units,
    (SELECT count(*)::int FROM public.units WHERE active = true) AS active_units,
    (SELECT count(*)::int FROM public.unit_profiles) AS unit_profiles,
    (SELECT count(*)::int FROM public.unit_groups) AS unit_groups,
    (SELECT count(*)::int FROM public.members) AS members,
    (SELECT count(*)::int FROM public.members WHERE archived_at IS NULL) AS active_members,
    (SELECT count(*)::int FROM public.member_unit_history) AS member_unit_history,
    (SELECT count(*)::int FROM public.unit_families) AS unit_families,
    (SELECT count(*)::int FROM public.unit_callings) AS unit_callings,
    (SELECT count(*)::int FROM public.attendance_sessions) AS attendance_sessions,
    (SELECT count(*)::int FROM public.attendance_records) AS attendance_records,
    (SELECT count(*)::int FROM public.sacramental_minutes) AS sacramental_minutes,
    (SELECT count(*)::int FROM storage.objects) AS storage_objects
),
data_integrity AS (
  SELECT
    (SELECT count(*)::int
       FROM public.user_profiles p
      WHERE NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = p.id)) AS profiles_without_auth_user,
    (SELECT count(*)::int
       FROM auth.users u
      WHERE NOT EXISTS (SELECT 1 FROM public.user_profiles p WHERE p.id = u.id)) AS auth_users_without_profile,
    (SELECT count(*)::int
       FROM public.units u
      WHERE u.active = true
        AND NOT EXISTS (SELECT 1 FROM public.unit_profiles up WHERE up.unit_id = u.id)) AS units_without_profile,
    (SELECT count(*)::int
       FROM public.members m
      WHERE m.archived_at IS NULL
        AND NOT EXISTS (
          SELECT 1
            FROM public.member_unit_history h
           WHERE h.member_id = m.id
             AND h.unit_id = m.unit_id
             AND h.end_date IS NULL
        )) AS members_without_active_unit_history,
    (SELECT count(*)::int FROM (
      SELECT 1
        FROM public.members m
       WHERE m.archived_at IS NULL
       GROUP BY
         m.unit_id,
         lower(btrim(m.full_name)),
         m.gender,
         coalesce(m.birth_year, -1),
         coalesce(m.birth_month, -1),
         coalesce(m.birth_day, -1)
      HAVING count(*) > 1
    ) dup) AS duplicate_members_in_unit,
    (SELECT count(*)::int
       FROM public.members m
      WHERE m.birth_date > current_date
         OR (m.birth_year IS NOT NULL AND (m.birth_year < 1900 OR m.birth_year > extract(year FROM current_date)::int))) AS invalid_member_birth_dates,
    (SELECT count(*)::int
       FROM public.members m
       JOIN public.units u ON u.id = m.unit_id
      WHERE m.stake_id <> u.stake_id) AS members_with_mismatched_stake,
    (SELECT count(*)::int
       FROM public.attendance_records ar
       JOIN public.attendance_sessions s ON s.id = ar.session_id
      WHERE ar.unit_id <> s.unit_id OR ar.stake_id <> s.stake_id) AS attendance_records_with_mismatched_scope,
    (SELECT count(*)::int
       FROM public.attendance_sessions s
      WHERE s.visitors_count < 0
         OR coalesce(s.numeric_count, 0) < 0
         OR coalesce(s.online_count, 0) < 0) AS attendance_sessions_invalid_counts,
    (SELECT count(*)::int
       FROM public.attendance_sessions s
      WHERE s.session_date > current_date + 7) AS attendance_sessions_far_future_dates
),
synthetic_leak AS (
  SELECT
    (SELECT count(*)::int
       FROM auth.users
      WHERE email ILIKE '%@example.test' OR email ILIKE '%@exemplo.com') AS synthetic_auth_emails,
    (SELECT count(*)::int
       FROM public.user_profiles
      WHERE email ILIKE '%@example.test' OR email ILIKE '%@exemplo.com') AS synthetic_profile_emails,
    (SELECT count(*)::int
       FROM public.stakes
      WHERE name ILIKE '%sintetic%'
         OR name ILIKE '%sintétic%'
         OR legacy_id IN ('stake-a', 'stake-b')) AS synthetic_stakes,
    (SELECT count(*)::int
       FROM public.units
      WHERE name ILIKE '%sintetic%'
         OR name ILIKE '%sintétic%'
         OR name ILIKE '%teste planilha%'
         OR legacy_id IN ('unit-a1', 'unit-a2', 'unit-b1', 'unit-b2')) AS synthetic_units,
    (SELECT count(*)::int
       FROM public.members
      WHERE full_name ILIKE '%sintetic%'
         OR full_name ILIKE '%sintétic%'
         OR full_name ILIKE '%exemplo%'
         OR legacy_id LIKE 'mem-synth-%') AS synthetic_members
),
attendance_totals AS (
  SELECT
    (SELECT count(*)::int FROM public.attendance_sessions WHERE status = 'completed') AS completed_sessions_count,
    (SELECT count(*)::int FROM public.attendance_records WHERE present = true) AS total_present_records,
    (SELECT coalesce(sum(visitors_count), 0)::int FROM public.attendance_sessions) AS total_visitors,
    (SELECT coalesce(sum(coalesce(online_count, 0)), 0)::int FROM public.attendance_sessions) AS total_online,
    (SELECT count(*)::int FROM public.attendance_sessions WHERE numeric_count IS NOT NULL) AS total_numeric_sessions
)
SELECT jsonb_pretty(
  jsonb_build_object(
    'stage', '04.03',
    'all_checks_ok', (
      sr.public_tables = 46
      AND sr.tables_without_rls = 0
      AND sr.tables_without_force_rls = 0
      AND sr.anon_public_table_grants = 0
      AND sr.public_views_total = 2
      AND sr.views_without_security_invoker = 0
      AND sr.views_readable_by_anon = 0
      AND sr.public_custom_security_definer_funcs = 0
      AND sr.public_funcs_executable_by_anon = 0
      AND sr.private_security_definer_funcs >= 6
      AND sr.private_secdef_without_empty_search_path = 0
      AND sr.private_secdef_executable_by_anon = 0
      AND sr.hidden_system_admin_column_exists = true
      AND sr.user_profiles_rls_hides_system_admin = true
      AND sr.conference_assets_bucket_private_ok = true
      AND sr.conference_assets_policies = 4
      AND ec.active_stakes >= 1
      AND ec.system_admins >= 1
      AND di.profiles_without_auth_user = 0
      AND di.auth_users_without_profile = 0
      AND di.units_without_profile = 0
      AND di.members_without_active_unit_history = 0
      AND di.duplicate_members_in_unit = 0
      AND di.invalid_member_birth_dates = 0
      AND di.members_with_mismatched_stake = 0
      AND di.attendance_records_with_mismatched_scope = 0
      AND di.attendance_sessions_invalid_counts = 0
      AND di.attendance_sessions_far_future_dates = 0
      AND sl.synthetic_auth_emails = 0
      AND sl.synthetic_profile_emails = 0
      AND sl.synthetic_stakes = 0
      AND sl.synthetic_units = 0
      AND sl.synthetic_members = 0
    ),
    'schema_and_rls', to_jsonb(sr),
    'entity_counts', to_jsonb(ec),
    'data_integrity', to_jsonb(di),
    'synthetic_data_leak_check', to_jsonb(sl),
    'attendance_and_reports_totals', to_jsonb(at),
    'readiness_flags', jsonb_build_object(
      'has_active_stake', ec.active_stakes >= 1,
      'has_hidden_system_admin', ec.system_admins >= 1
    )
  )
) AS prod_0403_audit_json
FROM schema_and_rls sr
CROSS JOIN entity_counts ec
CROSS JOIN data_integrity di
CROSS JOIN synthetic_leak sl
CROSS JOIN attendance_totals at;
