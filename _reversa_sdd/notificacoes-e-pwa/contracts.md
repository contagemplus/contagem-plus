# Contratos HTTP (`notificacoes-e-pwa/contracts.md`)

> Contratos observados diretamente em `app/api/notifications/push/subscribe/route.ts` (`commit 5e18644`).

## Endpoint `/api/notifications/push/subscribe`

- **Arquivo:** `app/api/notifications/push/subscribe/route.ts` 🟢
- **Store server-side:** `lib/server/push-subscriptions-store.ts` → `.data/push-subscriptions.json`
- **Lacuna conhecida 🔴:** Atualmente `GET`, `POST` e `DELETE` não validam cookie/token de usuário autenticado no servidor; na Fase `02.04` devem exigir sessão válida.

### `GET /api/notifications/push/subscribe`
- **Saída `200`:**
  ```json
  {
    "configured": true,
    "publicKey": "<NEXT_PUBLIC_VAPID_PUBLIC_KEY | null>",
    "subscriptionsCount": 0
  }
  ```

### `POST /api/notifications/push/subscribe`
- **Entrada (`application/json`):**
  - `subscription`: `{ endpoint: string (https://), expirationTime?: number | null, keys: { p256dh: string, auth: string } }`
  - `scope`: `'unidade' | 'estaca'`
  - `userId`: `string` (obrigatório, não vazio)
  - `unitId?`: `string`
  - `stakeId?`: `string`
- **Respostas:**
  - `200`: `{ ok: true, configured: boolean, updatedAt: string }`
  - `400`: `{ error: string }` quando JSON inválido, endpoint não `https:`, chaves ausentes, `scope` inválido ou `userId` vazio.

### `DELETE /api/notifications/push/subscribe`
- **Entrada:** Query `?endpoint=<url>` ou JSON `{ endpoint: string }`
- **Respostas:**
  - `200`: `{ ok: true, removed: boolean }`
  - `400`: `{ error: "Endpoint obrigatório para remoção." }`
