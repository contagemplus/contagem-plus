-- Contagem+ — Verificador somente-leitura pós-migration da Etapa 04.01 (Produção vazia)
-- Uso: execute no SQL Editor do projeto de Produção (`contagem-plus-prod`) fora do alcance da IA.
-- Retorno: JSON agregado SEM dados pessoais (PII), SEM segredos e SEM conteúdo de registros.
-- Critério de aprovação 04.01: "all_checks_ok": true antes de iniciar a Etapa 04.02.

WITH schema_metrics AS (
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
      WHERE n.nspname = 'public' AND p.prosecdef) AS public_security_definer_funcs,
    (SELECT count(*)::int
       FROM pg_proc p
       JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'
        AND NOT EXISTS (
          SELECT 1
            FROM unnest(coalesce(p.proconfig, ARRAY[]::text[])) AS cfg
           WHERE cfg = 'search_path=""' OR cfg = 'search_path='
        )) AS public_funcs_without_empty_search_path,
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
        AND has_function_privilege('anon', p.oid, 'EXECUTE')) AS private_secdef_executable_by_anon
),
storage_metrics AS (
  SELECT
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
        AND policyname LIKE 'conference_assets_%') AS conference_assets_policies,
    (SELECT count(*)::int FROM storage.objects) AS storage_objects_count
),
empty_state AS (
  SELECT
    (SELECT count(*)::int FROM auth.users) AS auth_users,
    (SELECT count(*)::int FROM public.user_profiles) AS user_profiles,
    (SELECT count(*)::int FROM public.stakes) AS stakes,
    (SELECT count(*)::int FROM public.units) AS units,
    (SELECT count(*)::int FROM public.members) AS members,
    (SELECT count(*)::int FROM public.attendance_sessions) AS attendance_sessions,
    (SELECT count(*)::int FROM public.attendance_records) AS attendance_records,
    (SELECT count(*)::int FROM public.sacramental_minutes) AS sacramental_minutes
)
SELECT jsonb_pretty(
  jsonb_build_object(
    'stage', '04.01',
    'all_checks_ok', (
      sm.public_tables = 45
      AND sm.tables_without_rls = 0
      AND sm.tables_without_force_rls = 0
      AND sm.anon_public_table_grants = 0
      AND sm.public_views_total = 2
      AND sm.views_without_security_invoker = 0
      AND sm.views_readable_by_anon = 0
      AND sm.public_security_definer_funcs = 0
      AND sm.public_funcs_without_empty_search_path = 0
      AND sm.public_funcs_executable_by_anon = 0
      AND sm.private_security_definer_funcs >= 6
      AND sm.private_secdef_without_empty_search_path = 0
      AND sm.private_secdef_executable_by_anon = 0
      AND st.conference_assets_bucket_private_ok = true
      AND st.conference_assets_policies = 4
      AND st.storage_objects_count = 0
      AND es.auth_users = 0
      AND es.user_profiles = 0
      AND es.stakes = 0
      AND es.units = 0
      AND es.members = 0
      AND es.attendance_sessions = 0
      AND es.attendance_records = 0
      AND es.sacramental_minutes = 0
    ),
    'schema_security', to_jsonb(sm.*),
    'storage_security', to_jsonb(st.*),
    'clean_empty_state', to_jsonb(es.*)
  )
) AS prod_0401_audit_json
FROM schema_metrics sm
CROSS JOIN storage_metrics st
CROSS JOIN empty_state es;
