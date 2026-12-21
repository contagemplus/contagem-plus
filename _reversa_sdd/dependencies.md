# Dependências e Integrações — Contagem+ (Fase 1: Scout)

- **Versão de referência:** commit `5e18644` | tag `checkpoint-00.02-baseline`
- **Gerenciador de pacotes:** `npm` (`package-lock.json` presente)
- **Runtime observado no ambiente:** Node.js `v26.13.1`, npm `12.2.2`

---

## 1. Scripts (`package.json`) 🟢 CONFIRMADO

| Script | Comando | Uso |
|---|---|---|
| `dev` | `next dev -H 0.0.0.0 -p 3000` | Servidor local de desenvolvimento |
| `build` | `next build` | Build de produção (`output: 'standalone'` em `next.config.ts`) |
| `start` | `next start` | Servidor Next.js em produção |
| `lint` | `eslint .` | Análise estática ESLint (`eslint-config-next`) |
| `clean` | `next clean` | Limpeza do cache `.next` |
| `test:logic` | `node --import tsx --test lib/analytics/__tests__/*.test.ts lib/services/__tests__/*.test.ts lib/services/__tests__/*.test.tsx lib/export/__tests__/*.test.ts lib/utils/__tests__/*.test.ts` | Suíte automatizada de lógica, serviços, exportação e utilitários (`85` arquivos) |

---

## 2. Dependências de Produção (`package.json`) 🟢 CONFIRMADO

| Pacote | Versão declarada | Uso observado no código (`app/`, `components/`, `lib/`) | Status |
|---|---|---|---|
| `next` | `^16.4.6` (instalado `16.4.6`) | Framework principal (App Router + API Routes + `standalone`) | 🟢 Em uso ativo |
| `react` | `^19.3.0` | Biblioteca de UI | 🟢 Em uso ativo |
| `react-dom` | `^19.3.0` | Renderização DOM | 🟢 Em uso ativo |
| `@react-pdf/renderer` | `^4.9.0` | Templates e geração de PDFs (`16` ocorrências de importação) | 🟢 Em uso ativo |
| `exceljs` | `^4.4.0` | Geração de planilhas `.xlsx` (`39` ocorrências) | 🟢 Em uso ativo |
| `jspdf` | `^4.2.1` | Geração auxiliar de PDF (`5` ocorrências) | 🟢 Em uso |
| `jspdf-autotable` | `^5.0.8` | Tabelas para `jspdf` (`lib/export/attendance-pdf.ts:2`) | 🟢 Em uso |
| `recharts` | `^3.10.1` | Gráficos e indicadores visuais (`9` ocorrências) | 🟢 Em uso ativo |
| `d3-scale` | `^4.0.2` | Escalas para gráficos (`2` ocorrências) | 🟢 Em uso |
| `d3-shape` | `^3.2.0` | Formas/arcos para gráficos (`2` ocorrências) | 🟢 Em uso |
| `motion` | `^14.1.0` | Animações e transições UI (`201` ocorrências) | 🟢 Em uso ativo |
| `sonner` | `^2.0.8` | Notificações toast (`7` ocorrências) | 🟢 Em uso ativo |
| `date-fns` | `^4.4.0` | Manipulação e formatação de datas | 🟢 Em uso |
| `clsx` | `^2.1.1` | Composição condicional de classes | 🟢 Em uso |
| `tailwind-merge` | `^3.3.1` | Mesclagem de classes Tailwind | 🟢 Em uso |
| `class-variance-authority` | `^0.7.1` | Variantes de componentes | 🟢 `0` imports diretos em `app/`, `components/`, `lib/`, `styles/`, `scripts/` (candidato a limpeza em `01.13`) |
| `autoprefixer` | `^10.4.21` | Prefixação CSS (`postcss.config.mjs:5`) | 🟢 Em uso |
| `postcss` | `^8.5.6` | Pipeline CSS | 🟢 Suporte ao Tailwind |
| `lightningcss` | `^1.33.0` | Processamento CSS | 🟢 `0` imports diretos no código-fonte (dependência transitiva/build) |
| `tapable` | `^2.3.3` | Utilitário webpack/build | 🟢 `0` imports diretos no código-fonte (utilitário transitivo de build) |
| `@google/genai` | `^2.4.0` | SDK Gemini AI | 🟢 `0` imports em `app/`, `components/` ou `lib/` (resquício/template; `.env.example` menciona `GEMINI_API_KEY`) |
| `redux` | `^5.0.1` | Gerenciamento de estado | 🟢 `0` imports em `app/`, `components/` ou `lib/` |
| `redux-thunk` | `^3.1.0` | Middleware Redux | 🟢 `0` imports diretos no código-fonte (candidato a limpeza em `01.13`) |
| `@hookform/resolvers` | `^5.2.1` | Resolvers de formulários | 🟢 `0` imports em `app/`, `components/` ou `lib/` |

---

## 3. Dependências de Desenvolvimento (`devDependencies`) 🟢 CONFIRMADO

| Pacote | Versão declarada | Papel observado |
|---|---|---|
| `typescript` | `^5.9.3` | Compilador TypeScript (`strict: true`, `noEmit: true`) |
| `tsx` | `^4.23.13` | Executor TypeScript para `npm run test:logic` e scripts |
| `vitest` | `^5.0.3` | Instalado em `devDependencies`; suíte principal usa `node --import tsx --test` |
| `eslint` | `^9.21.0` | Linter |
| `eslint-config-next` | `^16.4.6` | Presets ESLint do Next.js |
| `tailwindcss` | `^4.3.3` | Tailwind CSS v4 |
| `@tailwindcss/postcss` | `^4.3.3` | Plugin PostCSS do Tailwind v4 |
| `@tailwindcss/typography` | `^0.5.19` | Tipografia Tailwind |
| `tw-animate-css` | `^1.4.0` | Animações CSS utilitárias |
| `firebase-tools` | `^15.0.0` | CLI Firebase em `devDependencies`; `0` imports de SDK Firebase no código-fonte |
| `@types/node` | `^24` | Tipagens Node.js |
| `@types/react` / `@types/react-dom` | `^19.3.0` | Tipagens React 19 |

---

## 4. Integrações Externas e Variáveis de Ambiente 🟢 CONFIRMADO

- **Variáveis documentadas em `.env.example`:**
  - `GEMINI_API_KEY` e `APP_URL` (placeholders de ambiente AI Studio/Cloud Run; `@google/genai` não é importado no código).
  - `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (opcionais para Web Push em produção HTTPS; verificadas em `app/api/notifications/push/subscribe/route.ts`, `lib/server/push-subscriptions-store.ts` e `lib/services/pwa-notifications.ts`).
- **Fontes e imagens externas:**
  - `app/layout.tsx` carrega Google Fonts (`Roboto` e `Material Symbols Outlined`).
  - `next.config.ts` permite `remotePatterns` para `https://picsum.photos/**`.
- **Nuvem / Banco externo:** nenhuma integração ativa com Supabase, Firebase ou APIs externas de produção no código atual.
