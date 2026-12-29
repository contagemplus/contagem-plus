-- Contagem+ — Etapa 04.02: Bootstrap inicial de producao (partida limpa, zero dados legados)
-- EXECUTAR MANUALMENTE PELO RESPONSAVEL NO SQL EDITOR DO PROJETO DE PRODUCAO,
-- APOS aplicar todas as migrations (incluindo 20261229000100_0402_hidden_system_admin.sql).
--
-- ATENCAO:
--   - NUNCA executar `supabase/seed.sql` em producao.
--   - NUNCA commitar e-mails reais, senhas ou UUIDs de producao neste arquivo.
--   - Primeiro crie o usuario em Authentication -> Users -> Add user
--     (com e-mail confirmado e senha forte >= 10 caracteres) e copie o UUID gerado.

-- Passo A: Criar a estaca inicial (copie o `id` retornado para `<STAKE_UUID>`).
INSERT INTO public.stakes (name, status)
VALUES ('Estaca Contagem Brasil de Sião', 'active')
RETURNING id;

-- Passo B: Vincular a conta superior oculta (substitua os placeholders antes de executar).
INSERT INTO public.user_profiles (
  id,
  stake_id,
  username,
  email,
  role,
  calling_title,
  access_mode,
  unit_full_access,
  status,
  is_system_admin
)
VALUES (
  '<AUTH_USER_UUID>',
  '<STAKE_UUID>',
  'admin.sistema',
  '<EMAIL_ADMIN>',
  'estaca',
  'Administrador do Sistema',
  'geral',
  true,
  'active',
  true
);
