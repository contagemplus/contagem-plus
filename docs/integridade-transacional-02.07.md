# Integridade Transacional, Concorrência e Idempotência — Etapa 02.07

Data: 22/12/2026  
Status: **Concluída e validada localmente contra PostgreSQL real isolado (`@electric-sql/pglite`). Validação remota em Supabase Staging aguarda provisionamento autorizado pelo usuário.**

---

## 1. Escopo Auditado e Endurecido

Migration adicionada: [20261222000500_0207_transactional_integrity.sql](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/supabase/migrations/20261222000500_0207_transactional_integrity.sql)  
Hardening complementar: [20261222000600_0207_harden_attendance_rpc.sql](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/supabase/migrations/20261222000600_0207_harden_attendance_rpc.sql) (validação fail-fast de `p_records`, isolamento `stake_id + unit_id`, `p_allow_empty_records` explícito e upsert seletivo preservando `id`/`created_at` dos registros mantidos).

Todas as 4 RPCs permanecem **`SECURITY INVOKER` + `SET search_path = ''`** (zero `SECURITY DEFINER` em `public`, zero grants para `public`/`anon`):

| Operação | Mecanismos de Integridade / Concorrência / Idempotência |
| --- | --- |
| `save_attendance_session_atomic` (`02.03`/`02.06`) | Transação atômica sessão+registros+consumo retroativo, `FOR UPDATE`, OCC `40001`, corrida `CREATE` `23505`→`40001`, replay `sync_idempotency_keys` (`22023` em payload adulterado), `unique (session_id, member_id)` contra duplicata no lote. |
| `create_member_with_history` (evoluída `02.07`) | 8º parâmetro opcional `p_idempotency_key`; criação atômica membro+histórico inicial; replay retorna mesmo UUID sem duplicação; payload divergente rejeitado (`22023`). |
| `save_sacramental_minute_atomic` (nova `02.07`) | Criação/edição atômica com `FOR UPDATE`, OCC `40001` (`expected_version` obrigatório em updates), replay idempotente (`sync_idempotency_keys`), isolamento RLS por unidade (`full`). |
| `execute_unit_reorganization_atomic` (nova `02.07`) | `FOR SHARE` na unidade de destino, `FOR UPDATE` em membros ordenados por UUID (prevenção de deadlock), validação de pertinência integral à estaca (rollback total em falha parcial), encerramento/abertura atômica de `member_unit_history`, registro auditável em `unit_reorganizations` (exige RLS `gestao/unidades_estaca`), replay idempotente (`22023` em divergência). |

---

## 2. Evidências de Testes (`tests/db/transactional-integrity-02.07.test.ts`)

1. `create_member_with_history`: replay idempotente (1 membro, 1 histórico, mesmo UUID) + rejeição `22023` (`PASS`).
2. `save_sacramental_minute_atomic`: criação, replay, update `v1→v2`, conflito OCC `40001`, bloqueio RLS (`presB`/`anon`) (`PASS`).
3. `execute_unit_reorganization_atomic`: transferência ordenada `[a1_2, a1_1]` para `A2`, encerramento de histórico anterior, abertura de novo, `unit_reorganizations` gravada, replay idempotente sem duplicação e rejeição `22023` (`PASS`).
4. `execute_unit_reorganization_atomic`: mistura com membro de outra estaca → `P0002` + **ROLLBACK integral**; bloqueio para `liderA1`, `presB` e `anon` (`PASS`).
5. Duplo consumo de `retroactive_permission_id` → `42501` sem sessão órfã; duplicata de `member_id` em `p_records` → `23505` + **ROLLBACK total** (`PASS`).
6. Auditoria de catálogo: `0` funções `SECURITY DEFINER` em `public`, `100%` das tabelas `public.*` com `ENABLE+FORCE RLS`, `0` grants `anon` nas 4 RPCs (`PASS`).

---

## 3. Riscos e Pendências

- **Risco:** testes realizados em PostgreSQL real isolado (`@electric-sql/pglite`) com dados sintéticos; concorrência simultânea multi-conexão real (`READ COMMITTED`) e latência de rede ainda precisam ser confirmadas em Supabase Staging via `supabase db push` + `advisors`.
- **Reversão local:** `git reset --hard checkpoint-02.07-pre-tx` (ou `git revert <commit>`).
