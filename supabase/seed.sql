-- Contagem+ — Seed 100% SINTETICO para testes isolados (Etapa 02.03)
-- NENHUM dado real, nome real, telefone real ou credencial real.
-- IDs deterministicos apenas para facilitar testes automatizados e reprodutibilidade.

-- Usuarios sinteticos em auth.users (sem senhas reais)
insert into auth.users (id, email)
values
  ('10000000-0000-4000-8000-000000000001', 'presidencia-a@example.test'),
  ('10000000-0000-4000-8000-000000000002', 'sumo-a1@example.test'),
  ('10000000-0000-4000-8000-000000000003', 'lider-a1@example.test'),
  ('10000000-0000-4000-8000-000000000004', 'missao-a1@example.test'),
  ('10000000-0000-4000-8000-000000000005', 'inativo-a1@example.test'),
  ('10000000-0000-4000-8000-000000000006', 'presidencia-b@example.test')
on conflict (id) do nothing;

-- 2 Estacas sinteticas
insert into public.stakes (id, legacy_id, name, status)
values
  ('20000000-0000-4000-8000-00000000000a', 'stake-synth-a', 'Estaca Sintetica A', 'active'),
  ('20000000-0000-4000-8000-00000000000b', 'stake-synth-b', 'Estaca Sintetica B', 'active')
on conflict (id) do nothing;

-- 4 Unidades sinteticas (A1, A2, B1, B2)
insert into public.units (id, stake_id, legacy_id, name, active)
values
  ('30000000-0000-4000-8000-0000000000a1', '20000000-0000-4000-8000-00000000000a', 'unit-a1', 'Ala Sintetica A1', true),
  ('30000000-0000-4000-8000-0000000000a2', '20000000-0000-4000-8000-00000000000a', 'unit-a2', 'Ala Sintetica A2', true),
  ('30000000-0000-4000-8000-0000000000b1', '20000000-0000-4000-8000-00000000000b', 'unit-b1', 'Ala Sintetica B1', true),
  ('30000000-0000-4000-8000-0000000000b2', '20000000-0000-4000-8000-00000000000b', 'unit-b2', 'Ala Sintetica B2', true)
on conflict (id) do nothing;

insert into public.unit_profiles (unit_id, stake_id, unit_type)
values
  ('30000000-0000-4000-8000-0000000000a1', '20000000-0000-4000-8000-00000000000a', 'ala'),
  ('30000000-0000-4000-8000-0000000000a2', '20000000-0000-4000-8000-00000000000a', 'ala'),
  ('30000000-0000-4000-8000-0000000000b1', '20000000-0000-4000-8000-00000000000b', 'ala'),
  ('30000000-0000-4000-8000-0000000000b2', '20000000-0000-4000-8000-00000000000b', 'ala')
on conflict (unit_id) do nothing;

-- Grupo vinculado sintetico em A1
insert into public.unit_groups (id, stake_id, responsible_unit_id, legacy_id, name, status)
values
  ('40000000-0000-4000-8000-0000000000a1', '20000000-0000-4000-8000-00000000000a', '30000000-0000-4000-8000-0000000000a1', 'grp-a1', 'Grupo Sintetico A1', 'active')
on conflict (id) do nothing;

-- Perfis de acesso cobrindo toda a matriz de _reversa_sdd/permissions.md
insert into public.user_profiles (
  id, stake_id, unit_id, legacy_account_id, username, email, role, calling_title,
  access_mode, unit_access_scope, unit_full_access, status
)
values
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-00000000000a', null, 'acc-pres-a', 'presidencia_a', 'presidencia-a@example.test', 'estaca', 'Presidente da Estaca', 'geral', null, false, 'active'),
  ('10000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-00000000000a', null, 'acc-sumo-a1', 'sumo_a1', 'sumo-a1@example.test', 'estaca', 'Sumo Conselheiro', 'restrito', null, true, 'active'),
  ('10000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-00000000000a', '30000000-0000-4000-8000-0000000000a1', 'acc-lider-a1', 'lider_a1', 'lider-a1@example.test', 'unidade', 'Bispo', 'restrito', 'full', false, 'active'),
  ('10000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-00000000000a', '30000000-0000-4000-8000-0000000000a1', 'acc-missao-a1', 'missao_a1', 'missao-a1@example.test', 'unidade', 'Lider de Missao da Ala', 'restrito', 'missionary_coordination', false, 'active'),
  ('10000000-0000-4000-8000-000000000005', '20000000-0000-4000-8000-00000000000a', '30000000-0000-4000-8000-0000000000a1', 'acc-inativo-a1', 'inativo_a1', 'inativo-a1@example.test', 'unidade', 'Ex-Lider', 'restrito', 'full', false, 'inactive'),
  ('10000000-0000-4000-8000-000000000006', '20000000-0000-4000-8000-00000000000b', null, 'acc-pres-b', 'presidencia_b', 'presidencia-b@example.test', 'estaca', 'Presidente da Estaca', 'geral', null, false, 'active')
on conflict (id) do nothing;

-- Delegacao explicita do Sumo Conselheiro A somente para a Unidade A1 (DEC-01 = A)
insert into public.user_unit_delegations (user_id, unit_id, stake_id, granted_by)
values
  ('10000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-0000000000a1', '20000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-000000000001')
on conflict (user_id, unit_id) do nothing;

-- Membros sinteticos em A1, A2 e B1
insert into public.members (id, stake_id, unit_id, legacy_id, full_name, gender, birth_date, member_status, ministration_notes)
values
  ('50000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-00000000000a', '30000000-0000-4000-8000-0000000000a1', 'mem-a1-1', 'Pessoa Sintetica A1 Uno', 'M', '1990-05-12', 'membro', 'Nota confidencial sintetica A1'),
  ('50000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-00000000000a', '30000000-0000-4000-8000-0000000000a1', 'mem-a1-2', 'Pessoa Sintetica A1 Dois', 'F', '1994-09-20', 'novo_membro', null),
  ('50000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-00000000000a', '30000000-0000-4000-8000-0000000000a2', 'mem-a2-1', 'Pessoa Sintetica A2 Uno', 'F', '1988-02-01', 'membro', 'Nota confidencial sintetica A2'),
  ('50000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-00000000000b', '30000000-0000-4000-8000-0000000000b1', 'mem-b1-1', 'Pessoa Sintetica B1 Uno', 'M', '1992-07-04', 'membro', 'Nota confidencial sintetica B1')
on conflict (id) do nothing;

-- Sessoes e registros de frequencia sinteticos
insert into public.attendance_sessions (id, stake_id, unit_id, legacy_id, session_date, visitors_count, status)
values
  ('60000000-0000-4000-8000-0000000000a1', '20000000-0000-4000-8000-00000000000a', '30000000-0000-4000-8000-0000000000a1', 'sess-a1-1', '2026-12-20', 2, 'completed'),
  ('60000000-0000-4000-8000-0000000000a2', '20000000-0000-4000-8000-00000000000a', '30000000-0000-4000-8000-0000000000a2', 'sess-a2-1', '2026-12-20', 1, 'completed'),
  ('60000000-0000-4000-8000-0000000000b1', '20000000-0000-4000-8000-00000000000b', '30000000-0000-4000-8000-0000000000b1', 'sess-b1-1', '2026-12-20', 0, 'completed')
on conflict (id) do nothing;

insert into public.attendance_records (stake_id, unit_id, session_id, member_id, present, member_name_snapshot)
values
  ('20000000-0000-4000-8000-00000000000a', '30000000-0000-4000-8000-0000000000a1', '60000000-0000-4000-8000-0000000000a1', '50000000-0000-4000-8000-000000000001', true, 'Pessoa Sintetica A1 Uno'),
  ('20000000-0000-4000-8000-00000000000a', '30000000-0000-4000-8000-0000000000a1', '60000000-0000-4000-8000-0000000000a1', '50000000-0000-4000-8000-000000000002', false, 'Pessoa Sintetica A1 Dois')
on conflict (session_id, member_id) do nothing;

-- Ata sacramental sintetica em A1
insert into public.sacramental_minutes (id, stake_id, unit_id, legacy_id, meeting_date, content)
values
  ('70000000-0000-4000-8000-0000000000a1', '20000000-0000-4000-8000-00000000000a', '30000000-0000-4000-8000-0000000000a1', 'min-a1-1', '2026-12-20', '{"tema":"Servico sintetico"}'::jsonb)
on conflict (id) do nothing;

-- Reuniao missionaria sintetica em A1 e A2
insert into public.missionary_coordination_meetings (id, stake_id, unit_id, legacy_id, meeting_date, month, week_number, format)
values
  ('80000000-0000-4000-8000-0000000000a1', '20000000-0000-4000-8000-00000000000a', '30000000-0000-4000-8000-0000000000a1', 'miss-a1-1', '2026-12-18', 12, 3, 'presencial'),
  ('80000000-0000-4000-8000-0000000000a2', '20000000-0000-4000-8000-00000000000a', '30000000-0000-4000-8000-0000000000a2', 'miss-a2-1', '2026-12-18', 12, 3, 'online')
on conflict (id) do nothing;

-- Dados sinteticos de conselho/gestao na Estaca A e B
insert into public.stake_council_meetings (id, stake_id, legacy_id, meeting_date, status)
values
  ('90000000-0000-4000-8000-0000000000a1', '20000000-0000-4000-8000-00000000000a', 'sc-a-1', '2026-12-13', 'realizada'),
  ('90000000-0000-4000-8000-0000000000b1', '20000000-0000-4000-8000-00000000000b', 'sc-b-1', '2026-12-13', 'realizada')
on conflict (id) do nothing;

insert into public.stake_conferences (id, stake_id, legacy_id, title, conference_year, conference_month, status)
values
  ('91000000-0000-4000-8000-0000000000a1', '20000000-0000-4000-8000-00000000000a', 'conf-a-1', 'Conferencia Sintetica A', 2026, 11, 'active'),
  ('91000000-0000-4000-8000-0000000000b1', '20000000-0000-4000-8000-00000000000b', 'conf-b-1', 'Conferencia Sintetica B', 2026, 11, 'active')
on conflict (id) do nothing;

insert into public.stake_indicator_settings (stake_id, settings)
values
  ('20000000-0000-4000-8000-00000000000a', '{"mode":"synthetic"}'::jsonb),
  ('20000000-0000-4000-8000-00000000000b', '{"mode":"synthetic"}'::jsonb)
on conflict (stake_id) do nothing;
