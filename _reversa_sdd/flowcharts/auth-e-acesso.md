# Fluxograma — `auth-e-acesso` 🟢 CONFIRMADO

```mermaid
flowchart TD
    A["Inicio da aplicacao (AuthProvider)"] --> B["Ler localStorage auth_user"]
    B --> C{"Sessao existe e conta nao esta inactive?"}
    C -- Nao --> D["Limpar auth_user e redirecionar para /login"]
    C -- Sim --> E{"role == estaca?"}
    E -- Sim --> F["Chamar ensureConferenceAdminSession via POST /api/conference-forms/session"]
    E -- Nao --> G["Verificar getHomePathForUser(user)"]
    F --> G
    G --> H{"Escopo restrito missionary_coordination?"}
    H -- Sim --> I["Redirecionar para /unidade/membros/missao e restringir rotas"]
    H -- Nao --> J["Permitir navegacao Unidade ou Estaca conforme Policies e permissions"]
    J --> K{"Usuario da Estaca visita Unidade?"}
    K -- Sim --> L["switchActiveUnit: salvar origem em contagem_stake_user"]
    K -- Nao --> M["Fluxo normal ou Logout (limpa auth_user + contagem_stake_user + DELETE session)"]
```
