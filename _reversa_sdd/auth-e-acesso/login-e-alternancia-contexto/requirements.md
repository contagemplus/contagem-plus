# Login e Alternância de Contexto (`auth-e-acesso/login-e-alternancia-contexto`)

> Caso de uso aninhado de `auth-e-acesso` (`granularity = hybrid`).

## Visão Geral
Cobre a autenticação do usuário na tela `/login`, ativação inicial de sessão em `AuthProvider` e a alternância segura de contexto de um usuário da Estaca para operar temporariamente uma Unidade e retornar ao painel da Estaca.

## Responsabilidades
- Autenticar credenciais locais e persistir preferência do último login (`contagem_last_login_unit`).
- Validar status da conta (`active`) no carregamento inicial e responder a eventos `storage` entre abas.
- Alternar contexto de `estaca` para `unidade` (`switchActiveUnit`) e restaurar (`switchActiveToStake`) preservando a identidade original.

## Regras de Negócio
- Contas com `status === 'inactive'` nunca permanecem autenticadas após inicialização ou mudança em outra aba (`components/auth-provider.tsx:29-40`). 🟢
- O retorno para a Estaca depende da preservação do usuário original em `contagem_stake_user` e `memoryStakeUser` (`lib/services/access-switching.ts:44-66`). 🟢
- Ao alternar entre Estaca e Unidade, um reload completo da janela garante que hooks e caches em memória não retenham dados da unidade anterior (`lib/services/access-switching.ts:300,330`). 🟢
- Usuários de Estaca autenticados disparam `POST /api/conference-forms/session` via `ensureConferenceAdminSession` (`components/auth-provider.tsx:69-73,98-101`, `lib/services/conference-confirmation-forms.ts:860`); ao fazer logout ou limpar sessão, o cliente dispara `DELETE /api/conference-forms/session` (`components/auth-provider.tsx:89,105`). 🟢

## Requisitos Funcionais

| ID | Requisito | Prioridade | Critério de Aceite |
|----|-----------|-----------|-------------------|
| RF-01 | Autenticar usuário válido em `/login` e redirecionar via `getHomePathForUser` | Must | Usuário exemplo válido entra na rota correspondente ao seu papel e escopo |
| RF-02 | Alternar de Estaca para Unidade mantendo sessão de retorno | Should | `getUserAccessSwitchInfo` indica contexto delegado ativo e permite retorno em 1 clique |
| RF-03 | Invalidar sessão no logout e limpar cookie administrativo | Must | `auth_user` e `contagem_stake_user` são removidos e `/login` é exibido |

## Requisitos Não Funcionais

| Tipo | Requisito inferido | Evidência no código | Confiança |
|------|--------------------|---------------------|-----------|
| Segurança | Limpeza sincronizada entre abas via listener `window.addEventListener('storage', ...)` | `components/auth-provider.tsx:29-57` | 🟢 |

> Inferido a partir do código. Validar com equipe de operações.

## Critérios de Aceitação

```gherkin
Dado um líder de Estaca autenticado na área `/estaca/inicio`
Quando seleciona visitar a "Unidade Exemplo 1"
Então `contagem_stake_user` armazena o usuário da Estaca e a aplicação recarrega em `/unidade/dashboard`

Dado um usuário em `/login` com credencial inválida ou conta inativa
Quando tenta realizar login
Então o acesso é negado com mensagem clara e `auth_user` não é gravado
```

## Prioridade (MoSCoW)

| Requisito | MoSCoW | Justificativa |
|-----------|--------|---------------|
| RF-01, RF-03 | Must | Porta de entrada e saída obrigatória de toda a aplicação |
| RF-02 | Should | Fluxo frequente da presidência/sumo conselho, mas não bloqueia usuários locais da unidade |

> Prioridade inferida por frequência de chamada e posição na cadeia de dependências.

## Rastreabilidade de Código

| Arquivo | Função / Classe | Cobertura |
|---------|-----------------|-----------|
| `app/login/page.tsx` | Componente de login e `contagem_last_login_unit` | 🟢 |
| `components/auth-provider.tsx` | `AuthProvider`, `useAuth` | 🟢 |
| `lib/services/access-switching.ts` | `getUserAccessSwitchInfo`, `switchActiveUnit`, `switchActiveToStake` | 🟢 |
| `lib/services/account-permissions.ts` | `getHomePathForUser` | 🟢 |
