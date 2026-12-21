# Relatório de Confiança — Contagem+

> Gerado pelo Revisor em 2026-12-16 (versão de referência: commit `5e18644` | `checkpoint-00.02-baseline`)
> Atualizado após validação humana completa (`8/8` perguntas respondidas em `_reversa_sdd/questions.md`).

---

## Resumo Geral

| Nível | Quantidade | Percentual |
|-------|-----------|------------|
| 🟢 CONFIRMADO | 1223 | 95.3% |
| 🟡 INFERIDO   | 26 | 2.0% |
| 🔴 LACUNA     | 34 | 2.7% |
| **Total**     | 1283 | 100% |

**Confiança geral (todos os artefatos em `_reversa_sdd/`):** **96.3%** (`(1223 + 26 * 0.5) / 1283 * 100`)

**Confiança exclusiva das especificações SDD e arquitetura (excluindo as 671 linhas de arquivos da `code-spec-matrix.md`):** **93.1%** (`562` 🟢, `16` 🟡, `34` 🔴; `Total = 612`)

---

## Validação Estrutural e de Matrizes

- **Units SDD verificadas:** `27/27` (`13` units de módulo + `14` units de caso de uso aninhadas), todas com `requirements.md`, `design.md` e `tasks.md` presentes e coerentes (`0` arquivos canônicos ausentes).
- **Rastreabilidade `code-spec-matrix.md`:** `708/708` arquivos do escopo Scout contabilizados (`661` 🟢 direto + `10` 🟡 auxiliar de roteamento/erro/ícone Next.js = `671` vinculados, `94.8%`; `37` `n/a`). As `29` entradas de componentes/serviços/testes antes marcadas como `🟡` foram atribuídas diretamente às suas units `🟢`. Os `9` arquivos fora do núcleo Scout no commit `5e18644` (`.vscode/settings.json`, `prompts/*`, `scratch/*`) foram verificados como auxiliares não-executáveis.
- **Matriz de impacto `spec-impact-matrix.md`:** consistente com as fronteiras reais de persistência (`DbData`, chaves isoladas de atas/templates, `.data/` server-side) e dependências entre os `13` módulos.
- **Contrato OpenAPI (`openapi/contagem-plus-api.yaml`):** cobertura `9/9` (`100%`) das rotas reais em `app/api/**/route.{ts,tsx}`.
- **Auditoria de privacidade:** `0` e-mails, `0` telefones e `0` CPFs reais detectados em varredura automatizada sobre `_reversa_sdd/`.

---

## Por Spec

| Spec | 🟢 | 🟡 | 🔴 | Confiança |
|------|----|----|-----|-----------|
| `atas-sacramentais/` | 19 | 0 | 0 | 100.0% |
| `atas-sacramentais/lavratura-ata-e-boas-vindas/` | 13 | 0 | 0 | 100.0% |
| `auth-e-acesso/` | 22 | 1 | 5 | 80.4% |
| `auth-e-acesso/login-e-alternancia-contexto/` | 15 | 1 | 0 | 96.9% |
| `conferencias-e-formularios-publicos/` | 30 | 0 | 6 | 83.3% |
| `conferencias-e-formularios-publicos/confirmacao-publica-por-token/` | 17 | 0 | 1 | 94.4% |
| `coordenacao-missionaria/` | 18 | 1 | 1 | 92.5% |
| `coordenacao-missionaria/reuniao-guiada-e-rascunhos/` | 12 | 1 | 0 | 96.2% |
| `design-system-e-layout/` | 21 | 1 | 0 | 97.7% |
| `design-system-e-layout/tema-md3-e-shell-responsivo/` | 13 | 1 | 0 | 96.4% |
| `exportacoes-pdf-excel/` | 18 | 2 | 0 | 95.0% |
| `exportacoes-pdf-excel/geracao-relatorios-pdf-excel/` | 14 | 0 | 0 | 100.0% |
| `frequencia-visitantes-e-rascunhos/` | 23 | 0 | 0 | 100.0% |
| `frequencia-visitantes-e-rascunhos/lancamento-frequencia-dominical/` | 13 | 0 | 0 | 100.0% |
| `frequencia-visitantes-e-rascunhos/visitantes-e-frequencia-retroativa/` | 12 | 0 | 0 | 100.0% |
| `gestao-unidades-e-contas/` | 17 | 0 | 3 | 85.0% |
| `gestao-unidades-e-contas/reorganizacao-atomica-e-contas/` | 12 | 0 | 1 | 92.3% |
| `indicadores-e-dados/` | 19 | 1 | 0 | 97.5% |
| `indicadores-e-dados/calculo-indicadores-e-retencao/` | 12 | 1 | 0 | 96.2% |
| `membros-familias-e-chamados/` | 22 | 0 | 0 | 100.0% |
| `membros-familias-e-chamados/gestao-membros-familias-e-historico/` | 12 | 1 | 0 | 96.2% |
| `notificacoes-e-pwa/` | 19 | 0 | 6 | 76.0% |
| `notificacoes-e-pwa/lembretes-e-web-push/` | 14 | 0 | 0 | 100.0% |
| `persistencia-e-servicos/` | 19 | 0 | 2 | 90.5% |
| `persistencia-e-servicos/transacao-e-occ/` | 12 | 0 | 1 | 92.3% |
| `sumo-conselho-e-conselho-estaca/` | 17 | 1 | 0 | 97.2% |
| `sumo-conselho-e-conselho-estaca/conselho-e-escalas-discursantes/` | 11 | 1 | 0 | 95.8% |
| **Artefatos globais (sem `code-spec-matrix.md`)** | 116 | 3 | 8 | 92.5% |
| `traceability/code-spec-matrix.md` | 661 | 10 | 0 | 99.3% |

*(Obs.: nas contagens acima foram excluídas linhas de legenda de escala e títulos estruturais sem afirmação.)*

---

## Lacunas Pendentes 🔴

### Decisões de Produto Pendentes (`0/8`)
Todas as `8` perguntas de [`_reversa_sdd/questions.md`](_reversa_sdd/questions.md) foram validadas pelo stakeholder.

### Dívidas Arquiteturais e de Segurança Confirmadas no Legado (`01.x` / `02.x`)
- **`persistencia-e-servicos/` & `inventory.md`:** Ausência de Postgres/Supabase e teto de `~5MB` no `LocalStorage` (`02.03`/`02.05`).
- **`auth-e-acesso/` & `gestao-unidades-e-contas/`:** Autenticação client-side (`auth_user` + `hashPassword` determinístico) e sessão `cf_admin_session` confiada ao payload do cliente (`02.04`).
- **`conferencias-e-formularios-publicos/`:** Persistência em `.data/` e rate limiter em memória incompatíveis com Vercel Serverless (`02.05`/`02.08`).
- **`notificacoes-e-pwa/`:** Endpoint `/api/notifications/push/subscribe` sem autenticação server-side e `.data/push-subscriptions.json` (`02.04`/`02.05`).
- **`coordenacao-missionaria/`:** Políticas RLS rigorosas por `unit_id` e perfis autorizados para notas sensíveis na Fase `02.03`.

---

## Recomendações

- [ ] **Priorizar `01.03` (Bug Hunter) e `01.10` (Integridade e Privacidade)** sobre: expiração de `48h` + `'used'` em `RetroactivePermission`, consolidação de `contagem_atas_sacramentais` e `contagem_welcome_templates` no backup único, `pushsubscriptionchange` com `scope: 'unidade'` fixo (`public/sw.js:163-164`) e tratamento de erro em `SacramentalMinutesService` (`lib/services/sacramental-minutes.ts:54-58`).
- [ ] **Priorizar `01.04` (`untangle-codebase`)** na modularização de `lib/services/missionary-guided-service.ts` e `lib/storage.ts`.
- [ ] **Executar `01.08` (Performance) e `01.13` (Limpeza)**: converter import estático de `downloadReorganizationExcel` nas 2 páginas de reorganização para `import()` dinâmico e remover pacotes sem uso direto (`class-variance-authority`, `redux`, `redux-thunk`, `@google/genai`, `@hookform/resolvers`, `vitest`, `firebase-tools`) se confirmados desnecessários.
- [ ] **Executar `02.03`–`02.08` (Migração Supabase/Vercel)** implementando as decisões já validadas: opção "permanecer conectado" no login (`02.04`), OCC em atas sacramentais (`02.07`), fonte única `UnitCalling` e arquivamento não destrutivo (`02.03`), RLS para notas missionárias (`02.03`) e Web Push agendado server-side com app fechado (`02.x`/`03.x`).

---

## Histórico de Reclassificações

| De | Para | Afirmação | Evidência |
|---|---|---|---|
| 🟡 | 🟢 | `jspdf-autotable` em uso real | `lib/export/attendance-pdf.ts:2` |
| 🟡 | 🟢 | `autoprefixer` configurado no PostCSS | `postcss.config.mjs:5` |
| 🟡 | 🟢 | `class-variance-authority`, `lightningcss`, `tapable`, `redux-thunk`, `vitest` sem import direto no código-fonte | Varredura em `app/`, `components/`, `lib/`, `styles/`, `scripts/` |
| 🟡 | 🟢 | Visitantes em `AttendanceSession` e ausência de autosave dedicado na chamada dominical | `lib/types.ts`, `app/(app)/unidade/frequencia/`, `components/attendance/` |
| 🟡 | 🟢/🔴 | Algoritmo exato de `hashPassword` em `LocalStorage` (implementação confirmada; substituição obrigatória em `02.04`) | `lib/services/account-management.ts:374-383` |
| 🟡 | 🟢 | Projeção mínima `{ ref, fullName }` em `GET /api/conference-forms/[token]/members` | `lib/server/conference-forms-store.ts:145-164` |
| 🟡 | 🟢 | Disparo de `POST`/`DELETE /api/conference-forms/session` pelo `AuthProvider` | `components/auth-provider.tsx:69-73,89,98-105`, `lib/services/conference-confirmation-forms.ts:860` |
| 🟡 | 🟢 | Ausência de `contagem_storage_error` em `SacramentalMinutesService.save` | `lib/services/sacramental-minutes.ts:54-58` |
| 🟡 | 🟢 | Rejeição explícita de transação aninhada/reentrante em `beginTransaction()` | `lib/storage.ts:386-389` |
| 🟡 | 🟢 | Lock `contagem_plus_reorg_lock` com TTL automático de `5` minutos | `lib/services/unit-reorganization.ts:307-325` |
| 🟡 | 🟢 | `pushsubscriptionchange` envia `scope: 'unidade'` e `userId: 'sw-refresh'` fixos | `public/sw.js:151-166` |
| 🟡 | 🟢 | `import()` dinâmico nas exportações + 2 exceções estáticas de reorganização | `ExportAttendanceSheet.tsx:53,75`, `reorganizacoes/page.tsx:21`, `reorganizar/page.tsx:36` |
| 🟡 | 🔴 | `RetroactivePermission` declara `'expired'`, mas não há transição automática temporal no código | `lib/services/retroactive-attendance.ts:101-178`, `lib/storage.ts:2257-2262` |
| 🟡 | 🟢 | `29` entradas de componentes/serviços/testes na matriz `code-spec-matrix.md` vinculadas diretamente às suas units | `_reversa_sdd/traceability/code-spec-matrix.md` |
| 🔴 | 🟢 | Chamada dominical deve possuir autosave de rascunho (regra de produto confirmada) | `questions.md#pergunta-1` (validação humana em 2026-12-16) |
| 🔴 | 🟢 | Link de frequência retroativa deve expirar após 48h e após marcado como `'used'` | `questions.md#pergunta-2` (validação humana em 2026-12-16) |
| 🔴 | 🟢 | Atas sacramentais e templates de boas-vindas devem integrar backup único (`01.10`/`02.05`) e usar OCC em edições simultâneas (`02.07`) | `questions.md#pergunta-3` (validação humana em 2026-12-16) |
| 🟡/🔴 | 🟢/🟡 | Opção explícita "permanecer conectado" no login (`02.04`) confirmada; reload vs troca reativa fica para decisão técnica | `questions.md#pergunta-4` (validação humana em 2026-12-16) |
| 🟡 | 🟢 | Autocomplete `/api/conference-forms/[token]/members` mantido habilitado por padrão com `{ ref, fullName }` | `questions.md#pergunta-5` (validação humana em 2026-12-16) |
| 🔴 | 🟢 | Web Push deve funcionar com o aplicativo fechado (disparo server-side na Fase `02`/`03`) | `questions.md#pergunta-6` (validação humana em 2026-12-16) |
| 🟡 | 🟢 | Saída externa arquiva preservando `AttendanceRecord`; `UnitCalling` como única fonte derivando `UnitProfile.leadership` | `questions.md#pergunta-7` (delegação técnica em 2026-12-16) |
| 🔴 | 🟢/🔴 | Notas missionárias mantidas no histórico; políticas RLS rigorosas por `unit_id` mantidas como dívida para `02.03` | `questions.md#pergunta-8` (validação humana em 2026-12-16) |
