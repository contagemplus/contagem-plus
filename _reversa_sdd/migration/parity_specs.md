---
schemaVersion: 1
generatedAt: "2026-12-21T22:50:00-03:00"
reversa:
  version: "1.3.6"
kind: parity_specs
producedBy: inspector
---

# Especificação de Testes e Paridade da Migração — Contagem+

> Especifica todos os testes obrigatórios **antes** de executar `02.03`–`02.08`. Todos usam dados **100% sintéticos**.

## 1. Testes de Esquema e Constraints SQL (`02.03`)

- Criação limpa do zero via `supabase db reset` (todas as migrations em ordem).
- Rejeição de `visitors_count < 0`, `version < 1`, `month` fora de `1..12`, `status` inválido e `role` fora de `('estaca','unidade')`.
- Rejeição de duplicata de domingo/unidade/grupo em `attendance_sessions` (reunião principal e grupo vinculado).
- Rejeição de duplicata `(session_id, member_id)` em `attendance_records`.
- Preservação de `attendance_records` e snapshots ao arquivar (`archived_at`) um membro ou inativar um `unit_group`.

## 2. Matriz Obrigatória de Testes RLS — Positivo + Negativo (`02.03` / `02.04`)

Usar **2 Estacas sintéticas (`Estaca A`, `Estaca B`)** e **2 Unidades por Estaca (`A1`, `A2`, `B1`, `B2`)**:

| Perfil testado | Deve PERMITIR (`SELECT`/`INSERT`/`UPDATE` conforme papel) | Deve NEGAR (`0` linhas ou `42501`) |
| --- | --- | --- |
| **Presidência / Secretário (`Estaca A`, `geral`)** | Ler/gerenciar `A1`, `A2`, `conselho` e `gestao` de `Estaca A` | Qualquer leitura/escrita em `Estaca B` (`B1`, `B2`) |
| **Sumo Conselheiro (`Estaca A`, `restrito`, delegado a `A1`)** | Ler cards `conselho` de `Estaca A`; editar `coordenacao_missionaria`; acessar `A1` se `unit_full_access = true` | `gestao` (`frequencia_retroativa`, `gerenciamento_contas`, `base_dados_backup`); escrita em cards `visualizar`; acesso operacional a `A2` (não delegada) ou a `Estaca B` |
| **Líder de Unidade (`A1`, `full`)** | Ler/editar membros, frequência, atas, famílias, chamados e missão de `A1` | Qualquer dado de `A2`, `Estaca A` (`conselho`/`gestao`) ou `Estaca B` |
| **Coordenação Missionária (`A1`, `missionary_coordination`)** | Ler/editar `missionary_coordination_*` e leitura mínima necessária em `A1` | Alterar frequência, atas, famílias, chamados, notas fora de missão; qualquer acesso a `A2` ou `Estaca B` |
| **Público anônimo (`anon`)** | Zero acesso direto via PostgREST; acesso exclusivamente via Route Handlers `/api/conference-forms/[token]*` | `SELECT`/`INSERT`/`UPDATE`/`DELETE` direto em qualquer tabela `public.*` |

## 3. Testes de Autenticação, Autorização e Sessão (`02.04`)

- `POST /api/conference-forms/session` legado removido/substituído por validação JWT real do Supabase Auth (cookie forjado ou `role` spoofed → `401`/`403`).
- `POST`/`DELETE /api/notifications/push/subscribe` exigem sessão autenticada vinculada ao `auth.uid()` (sem sessão → `401`; outro usuário → `403`).
- `GET /api/notifications/push/subscribe` não expõe contagem global de inscrições a usuários não autenticados.
- Opção "permanecer conectado" em `/login` (`questions.md#pergunta-4`) respeita corretamente expiração/persistência.
- Conta desativada (`status = 'inactive'`) bloqueada imediatamente no login e nas funções RLS (`current_profile()`).

## 4. Testes de Paridade Funcional e Exportações (`02.05`)

- `npm run test:logic`: **748/748** passando (funções puras analíticas e exportações PDF/Excel preservadas).
- `npm run test:reference`: **53/53+** passando (contratos, acessibilidade, performance, segurança local, PWA, higiene).
- Paridade de indicadores: comparar saída de `lib/analytics/*` sobre base local vs. mesma base importada no Supabase (`0` divergência numérica).

## 5. Testes de Migração, Reconciliação e Idempotência (`02.05`)

- Payload corrompido ou com FK órfã → aborto imediato e **rollback total** (0 linhas parciais).
- Primeira importação → contagens, somas de presenças, visitantes e atas idênticas à origem (`0` divergências).
- Segunda importação (mesmo backup v2) → **`0` duplicatas** (idempotência por `legacy_id`).
- Ausência absoluta de `passwordHash` legado, `auth_user`, `contagem_stake_user` e `.session-secret` no banco destino.

## 6. Testes de Offline, Concorrência e Idempotência Transacional (`02.06` / `02.07`)

- **Outbox offline:** salvar frequência offline → enfileirar com `idempotency_key` → reconectar → sincronizar uma única vez (inclusive simulando timeout + retry → `0` registros duplicados).
- **Concorrência otimista (OCC):** dois clientes abrem a mesma ata/chamada com `version = 1`; cliente A salva (`version = 2`); cliente B tenta salvar com `expected_version = 1` → servidor retorna **`409 Conflict`**, dados de A não são sobrescritos e rascunho de B permanece preservado para decisão.
- **Reorganização atômica:** falha simulada no meio da RPC `unit_reorganizations` → rollback completo sem membros órfãos.
- **Rate limit distribuído:** `rate_limit_buckets` persiste contagem entre requisições sem depender de `Map` em memória.

## 7. Testes E2E Integrados e Segurança Pós-Deploy (`02.08` / `03.x`)

- Fluxo completo no **Vercel Preview** com dados sintéticos: login real → chamada → ata → indicação/missão → formulário público → exportação PDF/Excel → offline/reload/sync.
- Reexecução de `Gitleaks`, `Opengrep`, `npm audit` e `OWASP ZAP` (incluindo verificação de headers, cookies `Secure`/`HttpOnly`/`SameSite`, CSP e `no-store`).
