-- Contagem+ — Etapa 04.02: Conta superior oculta (is_system_admin)
-- Regras:
--   - Adiciona coluna `is_system_admin` (default false) em `public.user_profiles`.
--   - Nenhum usuario autenticado (nem mesmo estaca/geral) pode listar, alterar,
--     excluir, inserir ou promover outro perfil para `is_system_admin = true`.
--   - O proprio usuario `is_system_admin` continua lendo apenas a si mesmo
--     (`id = auth.uid()`) e mantendo acesso total as demais tabelas via
--     `role = 'estaca'` + `access_mode = 'geral'`.
--   - Criacao e manutencao de `is_system_admin = true` ocorrem exclusivamente
--     via SQL Editor / `service_role` fora do aplicativo.

alter table public.user_profiles
  add column if not exists is_system_admin boolean not null default false;

drop policy if exists user_profiles_select on public.user_profiles;
drop policy if exists user_profiles_insert on public.user_profiles;
drop policy if exists user_profiles_update on public.user_profiles;
drop policy if exists user_profiles_delete on public.user_profiles;

create policy user_profiles_select on public.user_profiles for select to authenticated
  using (
    id = (select auth.uid())
    or (
      is_system_admin = false
      and (select private.has_card_access(stake_id, 'gestao', 'gerenciamento_contas', 'visualizar'))
    )
  );

create policy user_profiles_insert on public.user_profiles for insert to authenticated
  with check (
    is_system_admin = false
    and (select private.has_card_access(stake_id, 'gestao', 'gerenciamento_contas', 'alterar'))
  );

create policy user_profiles_update on public.user_profiles for update to authenticated
  using (
    is_system_admin = false
    and (select private.has_card_access(stake_id, 'gestao', 'gerenciamento_contas', 'alterar'))
  )
  with check (
    is_system_admin = false
    and (select private.has_card_access(stake_id, 'gestao', 'gerenciamento_contas', 'alterar'))
  );

create policy user_profiles_delete on public.user_profiles for delete to authenticated
  using (
    is_system_admin = false
    and (select private.has_card_access(stake_id, 'gestao', 'gerenciamento_contas', 'alterar'))
  );
