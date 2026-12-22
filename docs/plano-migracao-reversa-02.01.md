# Plano de Migração com Reversa — Etapa 02.01 (Resumo Executivo)

Data: 21/12/2026  
Baseline local estável: `8ae4223` (`checkpoint-01.14-local-final`).  
Escopo desta etapa: **somente planejamento e especificação** (nenhum recurso na nuvem criado, nenhum pacote instalado, nenhum código de aplicação alterado e nenhum dado real enviado).

---

## 1. Pacote completo de artefatos (`_reversa_sdd/migration/`)

| Artefato | Propósito |
| --- | --- |
| [migration_brief.md](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/_reversa_sdd/migration/migration_brief.md) | Objetivo, métricas de sucesso, restrições, riscos, stack alvo e escopo |
| [paradigm_decision.md](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/_reversa_sdd/migration/paradigm_decision.md) | Evolução incremental in-place (domínio puro + repositórios assíncronos + RLS) |
| [topology_decision.md](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/_reversa_sdd/migration/topology_decision.md) | Topologia `preservar` (aditiva: `lib/supabase/`, `lib/repositories/`, `supabase/`, `.github/workflows/`) |
| [screen_modernization_decision.md](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/_reversa_sdd/migration/screen_modernization_decision.md) | Telas em modo `literal` (MD3 light-first, mobile-first e `AppBottomSheet` preservados) |
| [target_data_model.md](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/_reversa_sdd/migration/target_data_model.md) | Modelo relacional PostgreSQL completo (UUID PK, `legacy_id`, OCC `version`, índices, FKs e Storage) |
| [target_architecture.md](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/_reversa_sdd/migration/target_architecture.md) | Escopo por Ala/Estaca, permissões/RLS para os 5 perfis existentes (sem novos cargos), ambientes e estratégia offline/`outbox` |
| [data_migration_plan.md](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/_reversa_sdd/migration/data_migration_plan.md) | Pipeline idempotente em 6 etapas, exclusões obrigatórias, reconciliação automática, Go/No-Go e rollback |
| [parity_specs.md](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/_reversa_sdd/migration/parity_specs.md) | Especificação completa dos testes antes da execução (SQL, matriz RLS, auth, paridade, idempotência, OCC/offline e E2E) |
| [ambiguity_log.md](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/_reversa_sdd/migration/ambiguity_log.md) | 6 decisões (`DEC-01`..`DEC-06`) aguardando confirmação explícita do usuário |
| [handoff.md](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/_reversa_sdd/migration/handoff.md) | Roteiro executável para `02.02`–`02.08` |

---

## 2. Síntese de decisões que exigem confirmação do usuário (`DEC-01` a `DEC-06`)

| ID | Tema | Recomendação | Alternativa |
| --- | --- | --- | --- |
| **`DEC-01`** | Visibilidade de `/estaca/dados` para Sumo Conselheiro | Restringir via RLS às unidades delegadas (coerente com exportações) | Permitir agregados da Estaca sem dados nominativos |
| **`DEC-02`** | Login no Supabase Auth | Solicitar e-mail real na ativação/convite (mantendo `username` como apelido e reset nativo) | Login apenas por `username` com e-mail sintético interno e reset pelo admin |
| **`DEC-03`** | Bucket `conference-assets` (imagens de conferência) | Bucket **privado** servido por proxy/URL assinada enquanto `status = 'open'` | Bucket público apenas para cabeçalho/OG |
| **`DEC-04`** | Granularidade do cutover de dados reais | Cutover por **Estaca inteira** (importação única idempotente + reconciliação) | Migração gradual unidade por unidade |
| **`DEC-05`** | Chaves paralelas (escalas, guias, preferências) | Incluir já na **1ª onda** de migração (`02.05`) | Deixar para 2ª onda curta |
| **`DEC-06`** | Troca de contexto Estaca ↔ Unidade | Evoluir para troca reativa sem reload completo quando possível | Manter reload completo atual via `window.location` |

> **Atenção:** nenhuma implementação de `02.03`–`02.05` alterará regras de permissão sem sua confirmação explícita acima.
> **Pré-requisito de dados reais (`00.02`):** executar e validar o backup manual do `LocalStorage` real conforme [guia-backup-e-restauracao-local.md](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/docs/guia-backup-e-restauracao-local.md) antes da migração em `02.05`.
