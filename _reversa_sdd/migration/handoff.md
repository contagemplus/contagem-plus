---
schemaVersion: 1
generatedAt: "2026-12-21T22:50:00-03:00"
reversa:
  version: "1.3.6"
kind: handoff
producedBy: orchestrator
---

# Handoff — Plano de Migração Contagem+ (`02.01` → `02.02`–`02.08`)

## ⚠️ Leitura obrigatória primeiro

1. [`paradigm_decision.md`](paradigm_decision.md) — evolução incremental in-place com repositórios assíncronos + RLS.
2. [`topology_decision.md`](topology_decision.md) — topologia **`preservar`** (aditiva).
3. [`screen_modernization_decision.md`](screen_modernization_decision.md) — telas em modo **`literal`** (MD3 light-first intacto).

## Artefatos produzidos em `02.01`

| Artefato | Responsável | Status |
| --- | --- | --- |
| `migration_brief.md` | orchestrator | criado |
| `paradigm_decision.md` | paradigm_advisor | criado |
| `topology_decision.md` | designer (Fase 1) | criado |
| `screen_modernization_decision.md` | screen_translator (Fase 1) | criado |
| `target_data_model.md` | designer (Fase 2) | criado |
| `target_architecture.md` | designer (Fase 2) | criado |
| `data_migration_plan.md` | designer (Fase 2) | criado |
| `parity_specs.md` | inspector | criado |
| `ambiguity_log.md` | orchestrator | **0 decisões pendentes (`DEC-01`..`DEC-06` aprovadas)** |
| `.state.json` | orchestrator | `complete` |
| `handoff.md` | orchestrator | criado |

## Pré-requisitos antes de iniciar execução na nuvem (`02.02`–`02.05`)

- **Decisões de produto/permissões (`DEC-01`..`DEC-06`):** **✅ todas aprovadas em `21/12/2026`** (ver [`ambiguity_log.md`](ambiguity_log.md)).
- **`00.02`** (backup manual do `LocalStorage` real pelo usuário) obrigatório antes da migração real de dados em `02.05`.
- Autorização explícita do usuário para criar recursos externos (repositório GitHub privado, projetos Supabase Staging/Prod e projeto Vercel).

## Sequência de execução da Fase `02-Migracao`

1. **`02.02` — GitHub privado e integração contínua:** criar repositório privado, publicar commit estável revisado (após autorização) e configurar GitHub Actions (`npm ci`, `tsc`, `lint`, `test:reference`, `test:logic`, `build`, `Gitleaks`, `Opengrep`).
2. **`02.03` — Supabase — esquema, RLS e dados:** implementar migrations SQL de `target_data_model.md`, funções `SECURITY DEFINER`, `ENABLE/FORCE RLS` e testes positivos/negativos da matriz de `parity_specs.md`.
3. **`02.04` — Autenticação e autorização:** integrar Supabase Auth SSR com e-mail real obrigatório no registro/ativação, autorrecuperação por e-mail e link assistido de uso único gerado pelo líder via server-side (`DEC-02`, sem acesso às senhas); substituir `auth_user`/`hashPassword`/`cf_admin_session` client-trusted, proteger `/api/notifications/push/subscribe`, adicionar opção "permanecer conectado" no `/login` e evoluir troca reativa Estaca ↔ Unidade (`DEC-06`).
4. **`02.05` — Persistência e migração de registros:** criar `lib/repositories/`, importador idempotente baseado em `legacy_id` + backup v2, reconciliação automática e migração de `.data/`.
5. **`02.06` — Sincronização offline e concorrência:** implementar fila `outbox` com `idempotency_key` e resolução de conflitos (`409 Conflict`).
6. **`02.07` — Integridade transacional, concorrência e idempotência:** RPCs transacionais (chamada + consumo de token retroativo, reorganização de unidades, importação de backup) e testes de concorrência.
7. **`02.08` — Vercel Preview e configuração segura:** ambiente Preview com dados 100% sintéticos, `rate_limit_buckets`, revisão de CSP/headers e testes E2E integrados.

## Adendo V4 (`2026-12-22`) — Governança de Staging vs. Produção

- **Dispensa `00.02` registrada:** em `22/12/2026`, o usuário autorizou dispensar backup manual do `LocalStorage` por conter exclusivamente dados fictícios descartáveis. Backups de código, Git e eventuais dados não fictícios continuam obrigatórios.
- **GitHub `02.02` sincronizado:** repositório privado `origin` (`https://github.com/contagemplus/contagem-plus.git`) vinculado com `main` em `45d8b98`. O push e a futura vinculação GitHub → Vercel **não** devem disparar publicação automática de produção.
- **Separação estrita Preview/Staging × Produção (`04.01`–`04.05`):** o ambiente de testes/Preview usa apenas dados sintéticos e nenhum conector de produção é concedido à IA. A preparação da produção (`04.01`), importação real via CLI dry-run/apply (`04.02`), validação pós-importação (`04.03`), piloto (`04.04`) e liberação definitiva (`04.05`) são executadas exclusivamente pelo operador autorizado fora do workspace da IA, mediante aprovações explícitas.
- **Restrição permanente de gratuidade (`$0`):** toda a arquitetura permanece estritamente em **Supabase Free**, **Vercel Hobby** e **GitHub Free**, sem upgrades ou add-ons pagos. Recursos pagos opcionais (ex.: *Leaked Password Protection*, *Page Integrity*, Redis pago, backups automáticos) são `N/A` e compensados por alternativas gratuitas documentadas em `docs/arquitetura-gratuita-e-limites.md`.
