# Lembretes e Web Push (`notificacoes-e-pwa/lembretes-e-web-push`), Design Técnico

> Especificação técnica extraída do código legado (`commit 5e18644`).

## Interface

| Símbolo | Assinatura | Retorno | Observação |
|---------|-----------|---------|------------|
| `evaluateUnitSacramentAttendanceReminders` | `(params)` | `NotificationCandidate[]` | `lib/services/unit-notifications.ts:261` |
| `getSundayConferenceException` | `(unitId, dateIso)` | Objeto de exceção \| `null` | `lib/services/unit-notifications.ts:167` |
| `evaluateUnitDailyBirthdayNotification` | `(params)` | Candidato diário | `lib/services/unit-notifications.ts:448` |
| `requestNotificationPermissionAndSync` | `(context)` | `Promise<PushSyncResult>` | `lib/services/pwa-notifications.ts:376` |

## Fluxo Principal
1. `UnitNotificationsRunner` executa no shell autenticado verificando `canReceiveUnitNotifications` e preferências em `unit-notification-preferences.ts`.
2. Consulta `evaluateUnitSacramentAttendanceReminders` e `evaluateUnitDailyBirthdayNotification`, marcando envio em `LocalStorage` com prefixo `contagem_unit_notified_v1:` para não repetir no mesmo dia.
3. Na tela de notificações, o usuário aciona `requestNotificationPermissionAndSync`, que verifica capacidades (`getPwaNotificationCapabilities`), obtém `PushSubscription` se houver VAPID e envia para `/api/notifications/push/subscribe`.

## Fluxos Alternativos
- **iOS fora do modo standalone:** `getPwaNotificationCapabilities` orienta instalação na Tela de Início antes de solicitar push.
- **Permissão negada ou sem VAPID:** exibe estado informativo sem quebrar o restante da página.

## Dependências
- `notificacoes-e-pwa`, `persistencia-e-servicos`, `conferencias-e-formularios-publicos`.

## Decisões de Design Identificadas

| Decisão | Evidência no código | Confiança |
|---------|---------------------|-----------|
| Deduplicação diária de lembretes locais por chave no `LocalStorage` | `lib/services/unit-notifications.ts:75,250` | 🟢 |

## Estado Interno
- Chaves `contagem_unit_notified_v1:*`, `contagem_push_subscription_v1`, preferências de notificação e `.data/push-subscriptions.json`.

## Observabilidade
- `getActivePushSubscriptionStatus` expõe estado ativo da inscrição local/servidor. 🟢

## Riscos e Lacunas
- 🟢 **Envio push com app fechado confirmado (`questions.md#pergunta-6`):** no código atual existe apenas a infraestrutura de assinatura e lembretes locais; o stakeholder confirmou que o Web Push **deve funcionar com o app fechado**, exigindo disparo agendado server-side (cron/Edge Function) e vínculo com `auth.uid()` na Fase `02`/`03`.
