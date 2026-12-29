# 04.03 — Validação Pós-Importação e Prontidão para o Piloto (`04.04`)

> **Regra obrigatória:** todas as execuções em Produção (`contagem-plus-prod`) são realizadas **exclusivamente pelo operador autorizado, fora do alcance da IA**. A IA recebe **somente** o JSON agregado e expurgado (zero nomes, e-mails, telefones, UUIDs ou `DATABASE_URL`).
>
> **Restrição permanente `$0` Free-Tier:** Supabase Free, Vercel Hobby (uso pessoal, voluntário e não comercial) e GitHub Free.

---

## 1. Quando executar este verificador

O script [`supabase/verify-prod-post-import-04.03.sql`](../supabase/verify-prod-post-import-04.03.sql) é **100% somente leitura** e reutilizável em dois momentos:

1. **Agora (fechamento da `04.03` em partida limpa):** valida integridade estrutural, `FORCE RLS`, isolamento da conta superior oculta (`is_system_admin`), ausência de registros fictícios (`seed.sql`) e consistência do estado inicial (`stakes = 1`, `system_admins = 1`, `units = 0`, `members = 0`).
2. **Logo após importar as planilhas reais das alas pela tela do app (dentro da `04.04`, antes de convidar outros líderes):** revalida contagens por entidade, integridade referencial (`member_unit_history` ativo para 100% dos membros), zero duplicidades e zero datas inválidas.

---

## 2. Como executar no SQL Editor de `contagem-plus-prod`

1. Acesse o painel do Supabase → projeto **`contagem-plus-prod`** → **SQL Editor → New query**.
2. Cole o conteúdo integral de [`supabase/verify-prod-post-import-04.03.sql`](../supabase/verify-prod-post-import-04.03.sql) e clique em **Run**.
3. Confirme que o JSON retornado mostra:
   - **`"all_checks_ok": true`**
   - Em **`schema_and_rls`**: `45` tabelas com `FORCE RLS`, `0` grants para `anon`, `2` views com `security_invoker`, `0` funções customizadas `SECURITY DEFINER` em `public`, `hidden_system_admin_column_exists: true`, `user_profiles_rls_hides_system_admin: true`, `conference_assets_bucket_private_ok: true` e `4` políticas no bucket privado.
   - Em **`data_integrity`**: **todos os 10 contadores iguais a `0`**.
   - Em **`synthetic_data_leak_check`**: **todos os 5 contadores iguais a `0`**.
   - Em **`readiness_flags`**: `has_active_stake: true` e `has_hidden_system_admin: true`.

> **Observação:** a função nativa `public.rls_auto_enable()` (criada automaticamente pelo Supabase quando o toggle *Enable RLS on new tables automatically* está ativo) é explicitamente ignorada em `public_custom_security_definer_funcs`, mas continua sendo verificado que `anon` não pode executá-la (`public_funcs_executable_by_anon = 0`).

---

## 3. Conferência manual local (após importar as planilhas reais)

Depois de importar as alas e membros pela tela **Estaca → Gestão → Base de Dados & Backup → Importar planilha**:

- Confira o **total de membros por ala** no aplicativo contra a quantidade de linhas válidas de cada planilha original.
- Sorteie **5 a 10 membros por ala** localmente e confirme:
  - nome completo na ordem correta (`Nome Sobrenome`);
  - sexo (`M`/`F`) e data de nascimento (com ou sem ano);
  - organização correta (jovens com ano calculados pela idade; membros sem ano classificados como Adulto no Quórum de élderes ou Sociedade de Socorro);
  - telefone válido formatado (ou vazio quando descartado por ser inválido).
- Confirme que nenhum dado de teste/fictício aparece em nenhuma ala.

---

## 4. Backup offline e regra de restauração segura

Antes de liberar acesso para os outros líderes na etapa **`04.04`**, valide o backup mais recente (RPO `<= 7` dias):

```powershell
$env:PATH = "C:\Program Files\PostgreSQL\17\bin;$env:PATH"
cd "D:\Vinícius\Contagem PLUS BACKUP\contagem+"
node scripts/backup-restore-postgres.mjs verify --file "D:\CofreOffline\contagem-prod-0402-bootstrap.dump" --max-age-days 7
```

*(Após importar as planilhas reais das alas, gere um novo dump offline em `D:\CofreOffline\` — ex.: `contagem-prod-0404-members.dump` — e execute `verify` nele.)*

> **Regra de segurança obrigatória:** qualquer ensaio de restauração contendo **dados reais** deve ocorrer **exclusivamente em ambiente local isolado e autorizado fora do alcance da IA** — **NUNCA** restaure backups reais no projeto `contagem-plus-staging` nem em ambiente acessível à IA.

---

## 5. Critério de retenção e rollback

Se **`"all_checks_ok"`** retornar **`false`**:
- **Mantenha o acesso de Produção fechado** (`Ignored Build Step` ativo na Vercel e zero novos convites em `auth.users`).
- Identifique apenas qual contador retornou valor diferente de `0` (sem compartilhar dados pessoais).
- Corrija a inconsistência ou restaure o último dump verificado em `D:\CofreOffline\` antes de reexecutar `verify-prod-post-import-04.03.sql`.
- **Não** realize testes intrusivos nem testes de carga em Produção.

---

## 6. Modelo de evidência expurgada (`04.03`)

```text
EVIDÊNCIA EXPURGADA — ETAPA 04.03
Data: ____/____/2026
Ambiente: contagem-plus-prod (isolado fora da IA)
all_checks_ok: true / false
public_tables: 45 | tables_without_force_rls: 0 | anon_grants: 0
system_admins: ___ | active_stakes: ___ | active_units: ___ | active_members: ___
data_integrity (todos = 0?): sim / não
synthetic_data_leak_check (todos = 0?): sim / não
backup verify ok: true / false | ageDays: ___ | sizeBytes: ___
```
