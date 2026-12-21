# Notificações e PWA (`notificacoes-e-pwa`), Design Técnico

> Especificação técnica extraída do código legado (`commit 5e18644`).

## Interface

Contratos HTTP completos detalhados em [contracts.md](file:///c:/Users/Cervantes%20BHZ/Desktop/CONTAGEM%20PLUS/contagem+/_reversa_sdd/notificacoes-e-pwa/contracts.md).

| Símbolo | Assinatura | Retorno | Observação |
|---------|-----------|---------|------------|
| `getPwaNotificationCapabilities` | `()` | `PwaNotificationCapabilities` | Verifica HTTPS/localhost, iOS standalone e VAPID (`lib/services/pwa-notifications.ts:90`) |
| `syncPushSubscription` | `(context: PushSyncContext)` | `Promise<PushSyncResult>` | Retorna `awaiting_vapid` se sem chave (`lib/services/pwa-notifications.ts:263`) |
| `evaluateUnitSacramentAttendanceReminders` | `(params)` | `NotificationCandidate[]` | Considera conferência e horário (`lib/services/unit-notifications.ts:261`) |
| `getTodayCallListBirthdays` | `(...)` | Aniversariantes do dia | `lib/services/unit-notifications.ts:408` |

## Fluxo Principal
1. Em produção, `app/layout.tsx` registra `/sw.js` (`CACHE_NAME = 'contagem-plus-v3'`); em desenvolvimento, desregistra qualquer SW ativo.
2. Os runners `UnitNotificationsRunner` e `StakeSundayCompletionNotifier` avaliam lembretes locais com base em preferências salvas no `LocalStorage`, horário da reunião sacramental, sessões já gravadas e exceções de conferência.
3. Quando o usuário habilita notificações push e há `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `syncPushSubscription` assina `pushManager` e envia para `POST /api/notifications/push/subscribe`.
4. Ao receber um evento `push`, `public/sw.js` exibe a notificação e sanitiza a URL de destino ao clicar.

## Fluxos Alternativos
- **Sem chave VAPID:** `syncPushSubscription` retorna `awaiting_vapid` preservando notificações locais.
- **`pushsubscriptionchange` no Service Worker:** tenta re-assinar e enviar para `/api/notifications/push/subscribe` (`scope: 'unidade'`, `userId: 'sw-refresh'`).

## Dependências
- `persistencia-e-servicos` (sessões, membros, perfis de unidade).
- `conferencias-e-formularios-publicos` (`getSundayConferenceException`).

## Decisões de Design Identificadas

| Decisão | Evidência no código | Confiança |
|---------|---------------------|-----------|
| Cache SWR ignorando `/_next/` e `/api/` para evitar servir chunks antigos após deploy | `public/sw.js:48-50` | 🟢 |
| Degradação graciosa para `awaiting_vapid` sem chave configurada | `lib/services/pwa-notifications.ts:317-319` | 🟢 |

## Estado Interno
- `LocalStorage['contagem_plus_notification_prefs_v1_<user>']`
- `LocalStorage['contagem_unit_notification_prefs_v1:<unitId>']`
- `LocalStorage['contagem_push_subscription_v1']`
- `LocalStorage['contagem_unit_notified_v1:<...>']`
- Arquivo `.data/push-subscriptions.json` no servidor.

## Observabilidade
- `GET /api/notifications/push/subscribe` expõe `configured`, `publicKey` e `subscriptionsCount`. 🟢

## Riscos e Lacunas
- 🔴 **Endpoint `/api/notifications/push/subscribe` sem autenticação:** permite `POST`/`DELETE` sem validar sessão autenticada nem vínculo real de `userId`, e `GET` expõe `subscriptionsCount` publicamente.
- 🔴 **Persistência em `.data/push-subscriptions.json`:** incompatível com Vercel Serverless sem migrar para Supabase (`02.05`).
- 🟢 **`pushsubscriptionchange` usa `scope: 'unidade'` e `userId: 'sw-refresh'` fixos (confirmado):** verificado em `public/sw.js:151-166`, podendo perder o vínculo original de conta Estaca vs Unidade ao renovar assinatura no Service Worker.
