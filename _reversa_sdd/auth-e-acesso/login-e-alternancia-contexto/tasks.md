# Login e Alternância de Contexto (`auth-e-acesso/login-e-alternancia-contexto`), Tarefas de Implementação

> Tarefas extraídas para preservação comportamental e futura migração de autenticação.

## Pré-requisitos
- [ ] `auth-e-acesso` base e `persistencia-e-servicos` disponíveis.

## Tarefas

- [ ] T-01, Preservar fluxo de login local com verificação de conta ativa e redirecionamento por `getHomePathForUser`
  - Origem no legado: `app/login/page.tsx:54`, `components/auth-provider.tsx:17-115`
  - Critério de pronto: Login válido redireciona corretamente para `/unidade/dashboard`, `/unidade/membros/missao` ou `/estaca/*`.
  - Confiança: 🟢

- [ ] T-02, Preservar troca de contexto Estaca ↔ Unidade em `access-switching.ts`
  - Origem no legado: `lib/services/access-switching.ts:67-335`
  - Critério de pronto: `switchActiveUnit` e `switchActiveToStake` preservam a sessão original da Estaca e restauram sem perda de permissão.
  - Confiança: 🟢

## Tarefas de Teste

- [ ] TT-01, Testar troca Estaca → Unidade → Estaca com usuário sintético (ver `requirements.md`, Critérios de Aceitação)
- [ ] TT-02, Testar bloqueio de login para conta com `status = 'inactive'` ou senha incorreta

## Tarefas de Migração de Dados

- [ ] TM-01, Migrar sessão `auth_user` e troca de contexto para token/claims do Supabase Auth sem depender de `LocalStorage` como fonte de verdade na etapa `02.04`

## Ordem Sugerida
1. `T-01` (hidratação e validação de sessão).
2. `T-02` (alternância de contexto sobre sessão válida).

## Lacunas Pendentes (🔴)
- Decidir se a alternância Estaca ↔ Unidade em arquitetura Supabase usará parâmetro de contexto na URL/estado reativo em vez de reload completo.
