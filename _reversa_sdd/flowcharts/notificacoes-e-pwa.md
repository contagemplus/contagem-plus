# Fluxograma — `notificacoes-e-pwa` 🟢 CONFIRMADO

```mermaid
flowchart TD
    A["App boot (app/layout.tsx)"] --> B{"NODE_ENV == production?"}
    B -- Nao --> C["Desregistrar Service Workers em dev"]
    B -- Sim --> D["Registrar /sw.js (cache contagem-plus-v3 Stale-While-Revalidate)"]
    D --> E["Avaliar getPwaNotificationCapabilities()"]
    E --> F{"HTTPS/localhost + permissao + VAPID public key?"}
    F -- Sem VAPID --> G["Retornar status awaiting_vapid sem erro"]
    F -- Com VAPID --> H["PushManager.subscribe -> POST /api/notifications/push/subscribe"]
    H --> I["Persistir em .data/push-subscriptions.json"]
    J["Runners locais (UnitNotificationsRunner / StakeSundayCompletionNotifier)"] --> K["Avaliar horarios, excecao de conferencia e aniversarios do dia"]
    K --> L["Exibir notificacao nativa ou in-app respeitando preferencias locais"]
```
