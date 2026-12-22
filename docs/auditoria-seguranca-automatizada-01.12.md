# Auditoria automatizada de segurança local — Etapa 01.12

Data: 21/12/2026  
Escopo: árvore de trabalho e histórico Git local (`27` commits, `19,82 MB`), código-fonte (`app/`, `components/`, `lib/`, `public/sw.js`), dependências (`package.json` / `package-lock.json`) e aplicação em execução local isolada (`http://127.0.0.1:3195`) com dados **100% sintéticos**.  
Restrições respeitadas: **nenhuma** conexão com GitHub (sem `git push`), Supabase ou Vercel; **nenhum** scan ativo no OWASP ZAP (somente passivo/baseline); **nenhum** valor bruto de segredo exibido ou gravado (`--redact`); pasta `.data/` removida após execuções locais sem leitura de conteúdo.

> **Aviso de responsabilidade:** a ausência de alertas críticos ou a redução de achados automatizados **não constitui garantia absoluta de segurança**. Esta auditoria complementa (sem substituir) a revisão de arquitetura da Fase 02 (autenticação/autorização server-side e RLS no Supabase).

---

## 1. Ferramentas, versões, integridade (SHA-256) e escopo

Todos os binários foram baixados de releases oficiais e verificados byte a byte contra os hashes SHA-256 documentados em [inventario-skills-e-ferramentas.md](file:///d:/Vin%C3%ADcius/Contagem%20PLUS%20BACKUP/contagem+/docs/inventario-skills-e-ferramentas.md), fora do workspace Git (`%LOCALAPPDATA%\contagem-tools\`):

| Ferramenta | Versão | SHA-256 verificado | Modo / Escopo | Status |
| --- | --- | --- | --- | --- |
| **Gitleaks** | `8.30.1` | `d29144de…332afc4e` ✅ | `git` (27 commits) + `dir` (`--redact`) | Executado antes e depois |
| **Opengrep** | `2.1.0` | `de250811…93ea04ab` ✅ | SAST (672 arquivos tracked, 11 regras determinísticas) | Executado antes e depois |
| **OpenJDK JRE** | `21.0.13.1+2` LTS | `e15ee1e5…7fffc6c1` ✅ | Runtime para OWASP ZAP | Verificado |
| **OWASP ZAP** | `2.17.1` | `2701b3e6…eefa5070` ✅ | **Somente passivo/baseline** em 12 rotas locais (`127.0.0.1:3195`) | Executado antes e depois |
| **`npm audit`** | npm bundled (Node `22.24.0`) | — | Dependências totais e `--omit=dev` (produção) | Executado antes e depois |
| **Bandit** | — | — | **Não aplicável:** não há código Python de aplicação (apenas 2 scripts utilitários isolados em `scratch/`) | N/A |

---

## 2. Comparativo Antes × Depois

| Scanner / Métrica | Antes | Depois | Variação |
| --- | --- | --- | --- |
| **`npm audit` (total)** | `49` (`2` críticas, `18` altas, `29` moderadas) | **`5`** (`0` críticas, `2` altas, `3` moderadas) | **-90% (`0` críticas)** |
| **`npm audit` (produção `--omit=dev`)** | `17` (`2` críticas, `9` altas, `6` moderadas) | **`3`** (`0` críticas, `2` altas, `1` moderada) | **-82% (`0` críticas)** |
| **Gitleaks `dir` (`--redact`)** | `13` alertas (`1` perfil temp Chrome + `12` testes sintéticos) | `12` alertas (`12` testes sintéticos verificados) | Perfil temp com `encrypted_key` removido |
| **Gitleaks `git` (`--redact`, 27 commits)** | `14` alertas (`2` `.agents/` + `12` testes sintéticos) | `14` alertas (histórico imutável; **0 segredos reais**) | Sem necessidade de rotação/bloqueio |
| **Opengrep (`ts-math-random-token`)** | `7` ocorrências (1 real: `retroactive-attendance.ts:178`) | `6` ocorrências (0 tokens com `Math.random()`) | **Token retroativo migrado para CSPRNG** |
| **OWASP ZAP passivo — `High`** | `0` | **`0`** | Mantido |
| **OWASP ZAP passivo — `Low`** | `7` (`#10037 X-Powered-By`) | **`0`** | **Eliminado (-100%)** |
| **OWASP ZAP passivo — `#10020 Missing Anti-clickjacking`** | `8` | **`0`** | **Eliminado (-100%)** |
| **OWASP ZAP passivo — `#10038 CSP Header Not Set`** | `8` | **`0`** | **Eliminado (-100%)** |
| **OWASP ZAP passivo — `#10055 CSP unsafe-inline` (`script`/`style`)** | N/A (header ausente) | `8` + `8` | Trade-off documentado (Next.js App Router local sem nonce) |
| **OWASP ZAP passivo — `#90003 SRI Missing`** | `14` | `14` | Trade-off documentado (Google Fonts CSS dinâmico) |
| **OWASP ZAP passivo — `Informational`** | `6` (`#10109`, `#10027`) | `6` (`#10109`, `#10027`) | Informativos mantidos |

---

## 3. Achados confirmados e correções aplicadas

1. **Dependências vulneráveis não utilizadas (Crítico/Alto — `npm audit`):**
   - `@google/genai`, `@hookform/resolvers` e `firebase-tools` possuíam **0 referências** no código-fonte e puxavam `cross-spawn` (crítico), `proxy-addr` (crítico), `@modelcontextprotocol/sdk`, `body-parser`, `ws`, `fast-uri` e `@hono/node-server`.
   - **Correção:** `npm uninstall @google/genai @hookform/resolvers firebase-tools` (removeu **551 pacotes**) + `npm audit fix` seguro (sem `--force`).
2. **Arquivo temporário com `encrypted_key` DPAPI na árvore de trabalho (Médio — Gitleaks `dir`):**
   - Encontrada pasta **não rastreada** `docs/auditoria/screenshots/temp-chrome-profile/` (96 arquivos residuais de execução antiga do Chrome), contendo `Local State` com `encrypted_key":"REDACTED"`.
   - **Correção:** pasta removida integralmente (confirmada fora do índice Git via `git ls-files`).
3. **Token de autorização retroativa gerado com `Math.random()` (Médio — Opengrep, CWE-338):**
   - `lib/services/retroactive-attendance.ts:178` gerava token de liberação retroativa com `Date.now()` + `Math.random()`.
   - **Correção:** migrado para `globalThis.crypto.getRandomValues(new Uint8Array(16))` (128 bits hexadecimais CSPRNG). Também endurecido o fallback de `generateInviteToken()` em `lib/services/account-management.ts` para usar `getRandomValues` (sem fallback para `Math.random()`).
4. **Ausência de cabeçalhos HTTP de segurança e vazamento de `X-Powered-By` (Médio/Baixo — OWASP ZAP):**
   - **Correção em `next.config.ts`:** `poweredByHeader: false`, remoção de `hostname: 'picsum.photos'` não utilizado em `images.remotePatterns`, e adição global de `X-Frame-Options: SAMEORIGIN`, `Permissions-Policy: camera=(), microphone=(), geolocation=(), browsing-topics=()`, `Cross-Origin-Opener-Policy: same-origin` e `Content-Security-Policy` (`default-src 'self'`, `object-src 'none'`, `frame-ancestors 'self'`, `base-uri 'self'`, `form-action 'self'`).
5. **Superfície de SSRF/CSRF/abuso e cache em rotas de API locais (Médio — Revisão Bug Hunter / OWASP):**
   - **`app/api/notifications/push/subscribe/route.ts`:** adicionada validação `sec-fetch-site` (`cross-site → 403`), rate limit via `checkRateLimit` (30 req/min/IP), rejeição de hosts loopback/privados/link-local (`localhost`, `127.*`, `10.*`, `172.16-31.*`, `192.168.*`, `169.254.*`, `0.0.0.0`, `::1`, `fc/fd`, `fe80`, `*.local`, `*.internal`), limites de tamanho em todos os campos (`endpoint <= 1024`, `p256dh <= 256`, `auth <= 128`, IDs `<= 128`, `userAgent <= 256`) e `Cache-Control: no-store`.
   - **`app/api/conference-forms/route.ts`, `[token]/route.ts` e `session/route.ts`:** adicionado `Cache-Control: no-store` nas respostas JSON de dados/sessão e alinhado o atributo `secure` no `DELETE` de `session/route.ts`.

---

## 4. Falsos positivos descartados (com justificativa)

| Scanner | Local | Classificação | Justificativa |
| --- | --- | --- | --- |
| **Gitleaks (`git` / `dir`)** | `lib/services/__tests__/account-management.test.ts` (8×) e `missionary-only-account-access.test.ts` (4×) | Falso positivo (fixture sintético) | Verificado programaticamente sem exibir valores: `12/12` correspondem a strings sintéticas de teste unitário |
| **Gitleaks (`git`)** | `.agents/skills/bug-hunter/.bug-hunter-install-manifest.json:171` e `benchmark-suite.cjs:997` | Falso positivo (skill de terceiros) | Hash SHA-256 de manifesto e rótulo de métrica (`tokensPerTruePositive`) |
| **Opengrep (`ts-child-process`)** | `15` ocorrências baseline + `push/subscribe/route.ts:40` pós-correção | Falso positivo de regex | Todas são chamadas `RegExp.exec()` ou nomes de variáveis, zero uso de `child_process` |
| **Opengrep (`ts-window-open-no-noopener`)** | `app/(app)/estaca/gestao/frequencia-retroativa/page.tsx:143` | Falso positivo | Já passa explicitamente `"_blank", "noopener,noreferrer"` |
| **Opengrep (`ts-cookie-missing-httponly`)** | `app/api/conference-forms/session/route.ts:34,51` | Falso positivo | Já define `httpOnly: true` e `sameSite: 'lax'` |
| **Opengrep (`ts-dangerously-set-inner-html`)** | `app/layout.tsx:40` | Falso positivo | Script inline 100% estático (SW e recuperação de `ChunkLoadError`), sem entrada do usuário |
| **Opengrep (`ts-math-random-token`)** | `account-management.ts:263,264,583,973`, `demo-data.ts:176`, `PublicConferenceFormClient.tsx:77` | Baixo risco / N/A | IDs internos de entidade e dados de demonstração; os tokens reais usam `crypto.randomUUID()` / `getRandomValues()` |

---

## 5. Riscos residuais e pendências

1. **Dependências transitivas restantes (`5` no total / `3` em produção):**
   - `exceljs@4.4.0` → `unzipper` (alta, Zip Slip — caminho **não exercitado**; a aplicação apenas gera/exporta `.xlsx`, não descompacta arquivos externos) e `uuid` (moderada, v3/v5/v6).
   - `@tailwindcss/typography` → `postcss-selector-parser` (moderada, parser CSS em tempo de build).
   - `npm audit fix --force` faria downgrade destrutivo (`exceljs@3.4.0` e `@tailwindcss/typography@0.5.4`), portanto não foi aplicado; acompanhar releases upstream na Fase 02/03.
2. **CSP com `'unsafe-inline'` (`#10055`):** exigido nesta fase local pelo script inline de registro do Service Worker e hidratação do Next.js App Router. Migração para CSP baseada em `nonce` por requisição deve ser avaliada no deploy (Fase 02/03).
3. **SRI (`#90003`):** stylesheet externo de `Material Symbols Outlined` em `fonts.googleapis.com` varia conforme o User-Agent, impossibilitando hash `integrity` fixo. Alternativa futura: self-host do subset de ícones.
4. **Arquitetura local-first (`LocalStorage` e `.data/`):** autenticação client-side e sessão administrativa baseada em `userId`/`role` em `app/api/conference-forms/session/route.ts` serão substituídas por autenticação real + RLS no Supabase na Fase 02.
5. **Escopo do ZAP:** não foi executado scan ativo (`ascan`), reservado somente para ambiente isolado de Preview/staging com autorização explícita (`03.10`).

---

## 6. Validação pós-correção

- `tests/reference/security-audit-01.12.test.ts`: 5 novos testes de contrato/regressão cobrindo `next.config.ts`, remoção das 3 dependências, bloqueio SSRF/HTTP/cross-site/tamanhos em `push/subscribe`, `Cache-Control: no-store` em APIs e ausência de `Math.random()` em tokens de convite/retroativo.
- `npx.cmd tsc --noEmit`: **0 erros**.
- `npm.cmd run lint`: **0 erros / 10 avisos** pré-existentes.
- `npm.cmd run test:reference`: **49/49** (9 suítes, 0 falhas).
- `npm.cmd run test:logic`: **748/748** (120 suítes, 0 falhas).
- `npm.cmd run build`: **72/72** páginas.
- `npm.cmd run test:e2e:local`: **4/4** cenários sem erros de console, violações de CSP, exceções ou 5xx.
- `node tests/reference/browser-pwa-offline-01.11.mjs`: **5/5** cenários PWA/offline reais sem bloqueio de CSP.
