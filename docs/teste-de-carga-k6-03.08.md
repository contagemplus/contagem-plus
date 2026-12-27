# Etapa `03.08` — Teste de Carga com k6

**Data:** 2026-12-27  
**Branch:** `feat/03.08-k6-load-testing`  
**Ferramenta:** Grafana `k6.exe v2.4.0` (`windows/amd64`, SHA-256 `aaa90b3afc336faf90172c7addf45c4f41305f6f188e3d564f79466e80ac68e3`, instalado fora do repositório em `%LOCALAPPDATA%\contagem-tools\k6`)  
**Ambiente:** 100% local isolado (`next start -H 127.0.0.1 -p 3197`, `CONFERENCE_FORMS_DATA_DIR` temporário, `NODE_ENV=production`, `NEXT_PUBLIC_DATA_BACKEND=local`), **dados e contas 100% sintéticos**.  
**Trava de segurança:** `tests/load/k6-contagem-plus.js` bloqueia qualquer `BASE_URL` que não seja loopback (`127.0.0.1`/`localhost`) — zero carga contra produção, Preview compartilhado ou infraestrutura de terceiros.

---

## 1. Modelo de demanda, metas e orçamento (`$0` Free-Tier)

- **Escala realista da Estaca:**
  - **10 VUs:** operação comum de domingo (líderes de alas/ramos registrando e consultando simultaneamente).
  - **30 VUs:** pico dominical ou divulgação de link de conferência.
  - **100 VUs:** rajada de alta simultaneidade (ex.: abertura de inscrições em conferência da estaca).
  - **1.000 VUs:** **`N/A`** — sem justificativa operacional para uma estaca local, acima dos limites gratuitos do Supabase Free (`500 MB`, `5 GB egress/mês`) e Vercel Hobby (`4 CPU-h/mês`, `100 GB` transfer), e sem autorização expressa.
- **Critérios de interrupção (`abortOnFail: true`):**
  - `http_req_failed{expected:yes}`: `< 1%` (`delayAbortEval: 8s`)
  - `http_req_duration{kind:read}`: `p95 < 600 ms` (10/30 VUs) / `< 1.500 ms` (100 VUs)
  - `http_req_duration{kind:write}`: `p95 < 1.000 ms` (10/30 VUs) / `< 2.500 ms` (100 VUs)
  - `checks`: `> 99%`
  - `rate_limit_triggered`: `>= 1` (`429` + `Retry-After` confirmado em cenário separado com IP `203.0.113.x`)
- **Mix de tráfego (`k6-contagem-plus.js`):** ~80% leitura (`GET /api/health`, `GET /api/auth/me`, `GET /api/conference-forms/:token`, `GET /api/conference-forms?conferenceId=...&limit=50&offset=0`) e ~20% escrita (`POST /api/conference-forms/:token` com registros sintéticos únicos).

---

## 2. Gargalos encontrados e correções aplicadas

1. **`lib/server/conference-forms-store.ts` (gargalo principal em `100 VUs`):**
   - **Antes:** cada `GET` relia e executava `JSON.parse()` do arquivo inteiro do disco; cada `POST` serializava com `JSON.stringify(data, null, 2)` e executava `fs.mkdir` + `fs.writeFile` + `fs.rename` serializados no mutex (`writeP95` atingiu **`5.531,26 ms`** em `100 VUs`, acionando `abortOnFail`).
   - **Correção:** cache em memória validado por `mtimeMs`/`size`, `ensuredDataDir` (sem `fs.mkdir` repetido), serialização compacta `JSON.stringify(data)`, retry de leitura (`EPERM`/`EBUSY`/`EACCES`) e **group-commit atômico com versão monotônica** (`dirtyVersion` / `flushedVersion`): enquanto houver escrita pendente em memória, leituras **nunca** recarregam snapshot antigo do disco, e cada Promise só resolve após flush atômico durável em disco.
2. **`lib/server/conference-forms-security.ts`:**
   - **Antes:** `checkRateLimit` podava buckets usando apenas o `windowMs` da chamada atual (podendo apagar janelas mais longas como `5 min`) e somente acima de `2.000` entradas.
   - **Correção:** armazenamento `{ timestamps, windowMs }` por bucket com poda acima de `1.000` entradas respeitando o `windowMs` individual de cada chave.

---

## 3. Resultados comparáveis — Baseline × Pós-otimização (`10`, `30`, `100` VUs)

| VUs | Métrica | Baseline | Pós-otimização (`after`) | Variação |
|---:|---|---:|---:|---|
| **10** | Exit / Thresholds | PASS (`0`) | PASS (`0`) | — |
| **10** | Requisições / Throughput | `1.514` (`65,54 req/s`) | `1.500` (`64,01 req/s`) | estável |
| **10** | Erro esperado / Checks | `0%` / `100%` | `0%` / `100%` | — |
| **10** | Leitura `p50` / `p95` / `p99` | `10,11` / `36,79` / `49,54` ms | `14,40` / **`34,63`** / `42,56` ms | `p95` **`-5,9%`** |
| **10** | Escrita `p50` / `p95` / `p99` | `31,05` / `88,50` / `222,22` ms | `32,41` / **`69,35`** / `96,16` ms | `p95` **`-21,6%`** / `p99` **`-56,7%`** |
| **10** | Integridade de gravações | `181/181` (100%) | **`179/179` (100%)** | Exata |
| **10** | Pico RSS / CPU | `145,7 MB` / `9,80 s` | `146,1 MB` / `8,94 s` | `-8,8%` CPU |
| **10** | Rate limit `429` + `Retry-After` | `true` | `true` | OK |
| **30** | Exit / Thresholds | PASS (`0`) | PASS (`0`) | — |
| **30** | Requisições / Throughput | `2.501` (`107,24 req/s`) | **`3.453` (`147,94 req/s`)** | **`+38,0%`** req/s |
| **30** | Erro esperado / Checks | `0%` / `100%` | `0%` / `100%` | — |
| **30** | Leitura `p50` / `p95` / `p99` | `60,94` / `255,93` / `298,83` ms | `34,88` / **`98,34`** / `108,98` ms | `p95` **`-61,6%`** |
| **30** | Escrita `p50` / `p95` / `p99` | `311,28` / `697,07` / `837,04` ms | `156,08` / **`420,76`** / `462,68` ms | `p95` **`-39,6%`** |
| **30** | Integridade de gravações | `292/292` (100%) | **`400/400` (100%)** | Exata |
| **30** | Pico RSS / CPU | `243,8 MB` / `19,28 s` | **`217,1 MB`** / `16,25 s` | **`-11,0%`** RSS |
| **30** | Rate limit `429` + `Retry-After` | `true` | `true` | OK |
| **100** | Exit / Thresholds | **ABORT (`99`)** | **PASS (`0`)** | **Resolvido** |
| **100** | Requisições / Throughput | `1.672` (`139,54 req/s`, abort) | **`5.344` (`227,84 req/s`)** | **`+63,3%`** req/s |
| **100** | Erro esperado / Checks | `0%` / `100%` | `0%` / `100%` | — |
| **100** | Leitura `p50` / `p95` / `p99` | `50,13` / `330,23` / `357,94` ms | `214,99` / `413,15` / `555,31` ms | dentro de `<1.500 ms` |
| **100** | Escrita `p50` / `p95` / `p99` | `3.560,03` / `5.531,26` / `5.682,03` ms | **`544,16` / `1.683,75` / `1.846,68` ms** | `p95` **`-69,6%`** / `p50` **`-84,7%`** |
| **100** | Integridade de gravações | `176/218` (abort mid-flight) | **`635/635` (100%)** | **Exata** |
| **100** | Pico RSS / CPU | `298,3 MB` / `14,22 s` (abort) | `294,2 MB` / `21,64 s` (ciclo completo) | estável |
| **100** | Rate limit `429` + `Retry-After` | `false` (abortado) | **`true`** | OK |

> **Total de gravações confirmadas nos 3 degraus pós-otimização:** `179 + 400 + 635 = 1.214 / 1.214` (**100% íntegras**, zero perdas, zero duplicatas).

---

## 4. Nota sobre achado intermediário (durabilidade)

Durante a primeira tentativa do group-commit, a verificação automática `persistedDelta === confirmedWrites` detectou perda de gravações (`177/183`, `395/434`, `356/644`) quando um `GET`/`POST` fazia `fs.stat()` e recarregava o arquivo antigo do disco enquanto havia um flush pendente em memória. A correção com `dirtyVersion` / `flushedVersion` monotônicos eliminou completamente o problema (`179/179`, `400/400`, `635/635`).

---

## 5. Integridade transacional PostgreSQL, Persistência Multi-Instância & RTT Real

- **Persistência multi-instância resolvida (`lib/server/conference-forms-store.ts`):** quando `NEXT_PUBLIC_DATA_BACKEND=supabase` e `SUPABASE_SERVICE_ROLE_KEY` estão configurados, formulários e respostas usam diretamente `public.conference_confirmation_forms` e `public.conference_confirmation_responses` (`ENABLE+FORCE RLS`, `4` políticas cada, projeções explícitas sem `SELECT *`, verificação de `stake_id`, zero migrations novas), e `readUploadedImage` consulta o bucket privado `conference-assets` antes do fallback local. Em modo local/testes/k6 permanece o store otimizado (cache `mtimeMs`/`size`, JSON compacto, group-commit `dirtyVersion`/`flushedVersion` e fallback `EROFS`/`EACCES` para `os.tmpdir()`).
- **Suíte PGlite (`tests/db/load-integrity-03.08.test.ts`):**
  - Teste 1: 30 gravações completas de `public.save_attendance_session_atomic` + 10 replays idempotentes + conflito OCC `40001` = **30 sessões, 60 registros, 0 duplicatas**, **`p50 = 10,59 ms` | `p95 = 29,95 ms`**.
  - Teste 2: `ENABLE+FORCE RLS` em `public.conference_confirmation_forms` e `public.conference_confirmation_responses`, isolamento cross-stake (`presB`), cross-unit (`liderA1`) e `anon` (`42501`), e bloqueio de duplicata por `idempotency_key` (`23505`).
- **Medição não invasiva de RTT real (zero carga / zero estresse de cota Free-Tier):**
  - **Vercel Preview (`gru1`, 3 sondas `GET /api/health` via `curl.exe`):** `status=302` (Deployment Protection SSO ativa) — sonda 1 (fria TCP+TLS): `ttfb=568,7 ms`; sonda 2: `ttfb=116,3 ms`; sonda 3: `ttfb=262,7 ms`.
  - **Supabase Staging (`contagem-plus-staging` / `ernnndqpnhwprorqiprs`, `sa-east-1`):** restaurado e confirmado **`ACTIVE_HEALTHY`** (`select 1 as ok` OK, `PostgreSQL 17.12.0.012`, `conference_confirmation_forms` e `conference_confirmation_responses` com `ENABLE+FORCE RLS` e `4` políticas cada, `non_synthetic_users=0`, **`14,94 MB / 500 MB`** = `2,99%`). **Não** foi submetido a rajada de carga sintética externa.
- **Working tree limpo:** os 2 arquivos com aviso LF/CRLF (`confirmacoes/page.tsx` e `ConferenceFormBuilderSheet.tsx`) tiveram hash idêntico ao `HEAD` confirmado e foram restaurados (`git status` limpo).

---

## 6. Como reproduzir

```powershell
npm run build
node scripts/run-k6-load-03.08.mjs after
```

Requer `k6` instalado em `%LOCALAPPDATA%\contagem-tools\k6` (ou disponível no `PATH`).
