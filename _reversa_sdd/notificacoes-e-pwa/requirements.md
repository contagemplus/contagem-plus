# Notificações e PWA (`notificacoes-e-pwa`)

> Especificação executável do módulo `notificacoes-e-pwa` extraída do código-fonte (commit `5e18644`).

## Visão Geral
Gerencia o funcionamento offline do PWA (`public/manifest.json` e `public/sw.js`), as preferências de notificação da Unidade e da Estaca, os lembretes locais de frequência dominical e aniversariantes, a detecção de conclusão dominical da Estaca e o registro opcional de inscrições Web Push VAPID.

## Responsabilidades
- Cachear ativos estáticos e páginas via Service Worker (`contagem-plus-v3`) em produção, ignorando `/_next/` e `/api/`, e desregistrar SWs em desenvolvimento (`app/layout.tsx:47-52`).
- Avaliar capacidades PWA/Push (`getPwaNotificationCapabilities`), converter chave VAPID (`urlBase64ToUint8Array`) e sincronizar inscrição (`syncPushSubscription`).
- Avaliar lembretes locais da Unidade respeitando exceções de conferência (`evaluateUnitSacramentAttendanceReminders`, `getSundayConferenceException`) e aniversariantes da lista de chamada (`getTodayCallListBirthdays`).
- Persistir preferências em `LocalStorage` e inscrições Push no servidor em `.data/push-subscriptions.json` via `/api/notifications/push/subscribe`.

## Regras de Negócio
- Em `NODE_ENV !== 'production'`, `app/layout.tsx` desregistra Service Workers ativos para evitar conflito de HMR/cache (`app/layout.tsx:47-52`). 🟢
- `public/sw.js` executa estratégia *Stale-While-Revalidate* apenas para `GET` same-origin excluindo `/_next/` e `/api/`, e sanitiza URLs de clique em notificação para caminhos internos iniciados com `/` (`public/sw.js:10-15,41-73`). 🟢
- Quando `NEXT_PUBLIC_VAPID_PUBLIC_KEY` não está configurada, `syncPushSubscription` retorna status explícito `'awaiting_vapid'` sem lançar erro (`lib/services/pwa-notifications.ts:263,317-319`). 🟢
- Lembretes dominicais verificam conferências via `getSundayConferenceException` para não cobrar chamada de unidade em domingo de conferência (`lib/services/unit-notifications.ts:167-261`). 🟢
- `POST` e `DELETE` em `/api/notifications/push/subscribe` validam apenas HTTPS endpoint, chaves `p256dh`/`auth`, `scope` (`'unidade' | 'estaca'`) e `userId` não vazio, **sem verificação de sessão autenticada server-side** no modo atual `LocalStorage` (`app/api/notifications/push/subscribe/route.ts:30-118`). 🔴
- `.data/push-subscriptions.json` não sobrevive a deploys serverless efêmeros na Vercel (`02.08`). 🔴

## Requisitos Funcionais

| ID | Requisito | Prioridade | Critério de Aceite |
|----|-----------|-----------|-------------------|
| RF-01 | Cachear shell PWA em produção mantendo `/_next/` e `/api/` sempre na rede | Must | `public/sw.js` ignora `/_next/` e `/api/` e limpa caches diferentes de `contagem-plus-v3` |
| RF-02 | Avaliar lembretes de frequência dominical e aniversariantes da lista de chamada | Should | `evaluateUnitSacramentAttendanceReminders` suprime cobrança quando há sessão salva ou conferência |
| RF-03 | Registrar e remover inscrições Web Push VAPID com degradação graciosa | Should | Sem chave VAPID retorna `awaiting_vapid`; com payload inválido API retorna `400` |

## Requisitos Não Funcionais

| Tipo | Requisito inferido | Evidência no código | Confiança |
|------|--------------------|---------------------|-----------|
| Segurança | Sanitização de URL de notificação contra open redirect (`sanitizeNotificationPath`) e exigência de `https:` no endpoint push | `public/sw.js:10-15`, `lib/services/pwa-notifications.ts:55`, `app/api/notifications/push/subscribe/route.ts:9-17` | 🟢 |
| Segurança (Lacuna) | Ausência de autenticação server-side em `POST`/`DELETE /api/notifications/push/subscribe` | `app/api/notifications/push/subscribe/route.ts:30-118` | 🔴 |

> Inferido a partir do código. Validar exigência de sessão autenticada e envio real de Web Push antes da Fase `02`.

## Critérios de Aceitação

```gherkin
Dado o ambiente sem variável `NEXT_PUBLIC_VAPID_PUBLIC_KEY` configurada
Quando `syncPushSubscription` é executado pelo cliente
Então retorna status `awaiting_vapid` sem exibir falha ou lançar exceção

Dado uma requisição `POST /api/notifications/push/subscribe` com endpoint `http://` (não HTTPS)
Quando o endpoint valida `isValidHttpsEndpoint`
Então responde HTTP `400` recusando a inscrição insegura
```

## Prioridade (MoSCoW)

| Requisito | MoSCoW | Justificativa |
|-----------|--------|---------------|
| RF-01 | Must | Funcionamento instalável e offline-first da aplicação em celulares |
| RF-02, RF-03 | Should | Engajamento semanal sem depender de servidor push ativo |

> Prioridade inferida por frequência de chamada e posição na cadeia de dependências.

## Rastreabilidade de Código

| Arquivo | Função / Classe | Cobertura |
|---------|-----------------|-----------|
| `public/sw.js`, `public/manifest.json` | Service Worker `contagem-plus-v3` e manifesto | 🟢 |
| `lib/services/pwa-notifications.ts` | `getPwaNotificationCapabilities`, `syncPushSubscription`, `sanitizeNotificationUrl` | 🟢 |
| `lib/services/unit-notifications.ts` | `evaluateUnitSacramentAttendanceReminders`, `getSundayConferenceException`, `getTodayCallListBirthdays` | 🟢 |
| `lib/services/notification-preferences.ts`, `unit-notification-preferences.ts` | Preferências Estaca e Unidade | 🟢 |
| `lib/server/push-subscriptions-store.ts` | Persistência `.data/push-subscriptions.json` | 🟢 |
| `app/api/notifications/push/subscribe/route.ts` | `GET`, `POST`, `DELETE` inscrições Push | 🟢 |
