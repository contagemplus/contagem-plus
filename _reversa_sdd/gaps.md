# Lacunas e Decisões — Contagem+

> Atualizado pelo Revisor em 2026-12-16 (versão de referência: commit `5e18644` | `checkpoint-00.02-baseline`)
> Nível de documentação: `completo`

---

## 1. Decisões de Produto Validadas pelo Stakeholder (8/8)

Todas as `8` perguntas de validação em [`_reversa_sdd/questions.md`](_reversa_sdd/questions.md) foram respondidas e promovidas para regras confirmadas nas specs (aguardando implementação nas etapas indicadas):

1. **Autosave na chamada dominical (`frequencia-visitantes-e-rascunhos`)** — Deve possuir autosave de rascunho para evitar perda de marcações em fechamento acidental (`questions.md#pergunta-1`, evolução futura).
2. **Expiração de `RetroactivePermission` (`frequencia-visitantes-e-rascunhos`)** — Expirar automaticamente após **48 horas** da criação e imediatamente após ser marcado como `'used'` (`questions.md#pergunta-2`, alvo `01.03`/`02.04`).
3. **Consolidação de atas sacramentais no backup único e proteção em edição simultânea (`atas-sacramentais` / `persistencia-e-servicos`)** — Integrar `contagem_atas_sacramentais` e `contagem_welcome_templates` ao backup único do sistema (`01.10`/`02.05`) e aplicar controle de concorrência otimista (`version`/lock) em edições simultâneas da mesma ata (`questions.md#pergunta-3`, alvo `01.10`/`02.03`/`02.05`/`02.07`).
4. **Permanência de sessão na tela de login (`auth-e-acesso`)** — Criar opção explícita no login para o usuário escolher se deseja permanecer conectado ou não no dispositivo (`questions.md#pergunta-4`, alvo `02.04`); decisão técnica sobre reload vs troca reativa de contexto Estaca ↔ Unidade fica para avaliação técnica na Fase `02`.
5. **Autocomplete público de conferências (`conferencias-e-formularios-publicos`)** — Manter `GET /api/conference-forms/[token]/members` habilitado por padrão com a projeção mínima `{ ref, fullName }` já existente (`questions.md#pergunta-5`).
6. **Web Push com aplicativo fechado (`notificacoes-e-pwa`)** — Deve funcionar com o app fechado via disparo agendado server-side (cron/Edge Function) e correção do vínculo `scope`/`userId` em `public/sw.js:163-164` (`questions.md#pergunta-6`, alvo `02.x`/`03.x`).
7. **Arquivamento de saída externa e fonte única de chamados (`membros-familias-e-chamados`)** — Delegado à recomendação técnica: arquivar saída externa preservando `AttendanceRecord` sem exclusão física e adotar `UnitCalling` como única fonte de verdade derivando `UnitProfile.leadership` (`questions.md#pergunta-7`, alvo `02.03`).
8. **Retenção histórica e RLS de notas missionárias (`coordenacao-missionaria`)** — Manter `coordinationNotes` e `friendInfo.notes` registradas no histórico sem expurgo automático, aplicando isolamento rigoroso por `unit_id` e perfis autorizados via RLS (`questions.md#pergunta-8`, alvo `02.03`).

---

## 2. Decisões Pendentes de Validação Humana (0/8)

Nenhuma decisão de produto/negócio pendente em [`_reversa_sdd/questions.md`](_reversa_sdd/questions.md).

---

## 3. Dívidas Arquiteturais e de Segurança Confirmadas no Legado (Mapeadas para `01.x` e `02.x`)

Estas lacunas já são fatos observados na arquitetura atual (`LocalStorage` + filesystem `.data/`) e possuem destino explícito no roadmap do projeto:

1. **Ausência de banco relacional e limite de `~5MB` no `LocalStorage`**
   - O sistema ainda não possui cliente `@supabase/supabase-js`, schema SQL ou migrations (`_reversa_sdd/inventory.md:87`).
   - Crescimento contínuo de `sessions`, `records` e snapshots pode atingir `QuotaExceededError`.
   - **Etapa alvo:** `02.03` (Esquema e RLS) e `02.05` (Persistência e migração de dados).

2. **Autenticação client-side sem validação real em servidor**
   - `auth_user` em `LocalStorage` e `hashPassword` determinístico em `lib/services/account-management.ts:374-383` não oferecem segurança criptográfica de produção.
   - **Etapa alvo:** `02.04` (Autenticação e autorização).

3. **Emissão client-trusted de `cf_admin_session` em `/api/conference-forms/session`**
   - `POST /api/conference-forms/session` (`app/api/conference-forms/session/route.ts:15-31`) valida `sec-fetch-site` e `isAuthorizedStakeManagerRole(body.role)`, mas confia em `{ userId, role }` enviados pelo cliente por inexistência de tabela server-side de usuários.
   - **Etapa alvo:** `02.04` (validar via sessão JWT Supabase Auth).

4. **Endpoint `/api/notifications/push/subscribe` sem autenticação server-side**
   - `POST` e `DELETE` em `app/api/notifications/push/subscribe/route.ts:30-118` não validam sessão autenticada do `userId` informado, e `GET` expõe `subscriptionsCount` publicamente.
   - **Etapa alvo:** `02.04` / `02.05`.

5. **Persistência server-side em `.data/` e rate limiter em memória**
   - `.data/conference-forms.json`, `.data/uploads/`, `.data/.session-secret` e `.data/push-subscriptions.json`, além do `Map` em memória de `checkRateLimit`, são incompatíveis com múltiplas instâncias e deploys efêmeros em Vercel Serverless.
   - **Etapa alvo:** `02.05` e `02.08` (Vercel Preview e hardening).

6. **Fragmentação de chaves locais fora de `DbData`**
   - `contagem_atas_sacramentais`, `contagem_welcome_templates`, overrides de guias/mordomias e preferências de notificação vivem fora de `contagem_plus_data_v3`, sem proteção OCC única.
   - **Etapa alvo:** `01.10` (integridade/privacidade e backup) e `02.03` / `02.05`.
