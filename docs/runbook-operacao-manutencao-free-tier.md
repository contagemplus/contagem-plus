# Runbook de Operação e Manutenção Contínua — `$0` Free-Tier (Contagem+)

> **Uso exclusivo do operador autorizado (fora da IA).** Este documento consolida a rotina semanal, mensal, recuperação de pausa, retenção manual dentro de `500 MB`, enquadramento da Vercel Hobby e decisões arquiteturais de segurança sem custo (`$0`).

---

## 1. Rotina Semanal Pós-Domingo (`10 min`)

Execute após as reuniões de domingo (fora do ambiente de IA):

1. **Saúde da aplicação:** consultar `GET /api/health` (esperado: `200`, `{ "ok": true }`).
   *(Este endpoint **não** consulta o banco para respeitar a política anti-ping artificial do Supabase Free.)*
2. **Checagem de cotas no painel oficial:**
   - **Supabase Free:** banco `< 400 MB / 500 MB`, storage `< 800 MB / 1 GB`, egress `< 4 GB / 5 GB`, status `ACTIVE_HEALTHY`.
   - **Vercel Hobby:** Fast Data Transfer `< 80 GB / 100 GB`, Active CPU `< 3 h / 4 h`, `0` erros `5xx` na última hora.
3. **Backup manual semanal (obrigatório — sem backup automático/PITR no Free):**
   ```powershell
   # Defina DATABASE_URL apenas em memória na sessão do terminal seguro (nunca na CLI nem no Git)
   node scripts/backup-restore-postgres.mjs backup --file "D:\CofreOffline\contagem-backup-YYYY-MM-DD.dump" --apply
   node scripts/backup-restore-postgres.mjs verify --file "D:\CofreOffline\contagem-backup-YYYY-MM-DD.dump" --max-age-days 7
   ```
   Guarde o arquivo `.dump` **e** o manifesto `.sha256.json` em cofre offline fora do workspace e do Git.
4. **Backup JSON unificado (camada extra de segurança):** exportar pela interface do Contagem+ e manter no mesmo cofre offline (nunca commitar).

---

## 2. Rotina Mensal (`20 min`)

1. **Ensaio de restauração isolada (RPO `<= 7 dias` / RTO `30–60 min`):** restaurar o último `.dump` em um projeto/instância **isolada** (`--confirm-isolated-target`) e confirmar contagens e `FORCE RLS`.
2. **Segurança e higiene local:**
   ```powershell
   npm.cmd audit --omit=dev --audit-level=high
   node scripts/verify-public-repo-safety.mjs
   node scripts/verify-ai-workspace-hygiene-03.11.mjs
   node scripts/verify-pre-0401-gates.mjs
   ```
3. **Retenção manual para proteger a cota de `500 MB` (SQL Editor do Supabase, opcional quando uso crescer):**
   *(A tabela `public.rate_limit_buckets` já possui limpeza oportunista automática a cada 10 minutos em `lib/server/distributed-rate-limit.ts`.)*
   ```sql
   -- Conferir tamanho das tabelas de maior crescimento
   SELECT relname AS table_name,
          pg_size_pretty(pg_total_relation_size(relid)) AS total_size
   FROM pg_catalog.pg_statio_user_tables
   ORDER BY pg_total_relation_size(relid) DESC
   LIMIT 10;

   -- Limpeza opcional de chaves de idempotência antigas (> 90 dias)
   DELETE FROM public.sync_idempotency_keys
   WHERE created_at < now() - interval '90 days';

   -- Limpeza opcional de auditoria conforme prazo aprovado pelo controlador (ex.: > 12 meses)
   -- DELETE FROM public.audit_logs WHERE created_at < now() - interval '12 months';
   ```
   *Sempre faça backup manual antes de executar qualquer `DELETE`.*

---

## 3. Recuperação de Pausa Automática de 7 Dias (Supabase Free)

- Em uso dominical contínuo, o projeto permanece ativo naturalmente.
- Se ficar mais de `7` dias sem tráfego (ex.: recesso/férias), o Supabase pausa o projeto automaticamente.
- **Não** configure crons nem pings artificiais para contornar a pausa.
- **Reativação:** acesse o painel oficial do Supabase → selecione o projeto → clique em **Restore / Unpause** → aguarde `ACTIVE_HEALTHY` → valide `GET /api/health` e login de teste.

---

## 4. Enquadramento Vercel Hobby (Uso Pessoal / Não Comercial) e Contingência `$0`

- **Condição oficial dos Termos da Vercel:** o plano Hobby destina-se exclusivamente a **uso pessoal e não comercial** (sem cobrança por desenvolvimento, sem taxas, assinaturas, anúncios ou transações financeiras).
- **Recomendação antes de `04.01`:** o responsável deve confirmar formalmente que o uso do Contagem+ é **voluntário, interno e sem fins lucrativos/comerciais**.
- **Plano de contingência gratuito** caso o volume cresça ou haja restrição aos termos Hobby:
  - O projeto já possui **`output: 'standalone'`** habilitado em `next.config.ts` e **zero dependência de add-ons pagos** (sem `@vercel/analytics`, sem Redis pago, sem Image Optimization paga — imagens usam `unoptimized`).
  - Pode ser migrado para hospedagem gratuita/autogerida compatível (ex.: container Node 22 self-hosted, Netlify Free ou Cloudflare Workers via OpenNext) mantendo o mesmo PostgreSQL Supabase.

---

## 5. Decisão Arquitetural Documentada: CSP Estática (`#10055`) × Nonce Dinâmico (Next.js 16)

- Na revisão `03.12`, **todos os `16` alertas ZAP `#90003` (`SRI Attribute Missing`) foram eliminados** com o self-host de `public/fonts/material-symbols-outlined.woff2` (`464.748` bytes, `Cache-Control: public, max-age=31536000, immutable`, precache no `public/sw.js` e remoção de `fonts.googleapis.com` / `fonts.gstatic.com` da CSP).
- O alerta remanescente **`ZAP #10055` (`script-src 'self' 'unsafe-inline'`)** é um **trade-off consciente e documentado**:
  - No Next.js 16, CSP com `nonce` via `proxy.ts` exige chamar `headers()` no `app/layout.tsx`, o que força **100% das rotas a renderização dinâmica (SSR)**, quebrando `○ Static` (`80` páginas estáticas hoje) e multiplicando o consumo da cota **`4 CPU-h/mês`** da Vercel Hobby.
  - Em produção, **`'unsafe-eval'` já está removido**, todas as fontes/estilos externos foram removidos (`style-src 'self' 'unsafe-inline'`, `font-src 'self' data:`), não há `dangerouslySetInnerHTML` em `app/layout.tsx` e os dados são protegidos por sessão server-side + `FORCE RLS` + cookies `HttpOnly`/`SameSite=Lax`/`Secure`.
  - **Quando reconsiderar:** apenas se o aplicativo migrar para infraestrutura sem limite restrito de CPU-h ou quando hash-based CSP deixar de ser experimental no Next.js/Turbopack.

---

## 6. Checklist Rápido de Pré-`04.01`

1. Executar `node scripts/verify-pre-0401-gates.mjs --strict-prod` (deve retornar `readyForProdStrict: true` após preenchimento jurídico de `docs/governanca-lgpd-templates-03.09.md`).
2. Executar o runbook de revogação/isolamento de conectores em [`docs/auditoria-agentes-ia-03.11.md`](./auditoria-agentes-ia-03.11.md) (Seção 8).
3. Concluir testes físicos Android/iOS conforme [`docs/guia-validacao-fisica-android-ios-03.07.md`](./guia-validacao-fisica-android-ios-03.07.md) antes do piloto `04.04`.
