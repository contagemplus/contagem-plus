# Lembretes e Web Push (`notificacoes-e-pwa/lembretes-e-web-push`)

> Caso de uso aninhado de `notificacoes-e-pwa` (`granularity = hybrid`).

## Visão Geral
Detalha os lembretes locais disparados durante o uso na Unidade (chamada dominical e aniversariantes) e na Estaca (conclusão dominical das unidades), além do registro opcional de Web Push VAPID.

## Responsabilidades
- Verificar elegibilidade do usuário e preferências locais de notificação (`canReceiveUnitNotifications`, `resolveUnitNotificationDelivery`).
- Evitar notificações repetidas usando chaves de controle por data (`UNIT_NOTIFIED_STORAGE_PREFIX`).
- Suprimir lembretes dominicais quando há conferência cadastrada (`getSundayConferenceException`) ou sessão já salva (`hasUnitSacramentAttendanceRecorded`).
- Sincronizar inscrição Push com o navegador e API Next.js (`requestNotificationPermissionAndSync`, `syncPushSubscription`).

## Regras de Negócio
- `canReceiveUnitNotifications` restringe notificações da unidade a usuários elegíveis (`lib/services/unit-notifications.ts:118`). 🟢
- `evaluateUnitSacramentAttendanceReminders` compara horário atual com `sacramentMeeting` via `parseTimeToMinutes`/`formatMinutesToHHMM`, respeita `getSundayConferenceException` e verifica `hasUnitSacramentAttendanceRecorded` (`lib/services/unit-notifications.ts:77-265`). 🟢
- `getTodayCallListBirthdays` seleciona apenas membros ativos na lista de chamada que fazem aniversário no dia (`lib/services/unit-notifications.ts:408`). 🟢
- `sanitizeNotificationUrl` restringe links de notificação a caminhos relativos seguros (`lib/services/pwa-notifications.ts:55`). 🟢

## Requisitos Funcionais

| ID | Requisito | Prioridade | Critério de Aceite |
|----|-----------|-----------|-------------------|
| RF-01 | Avaliar lembretes dominicais considerando horário da reunião, conferências e sessões gravadas | Should | Não gera lembrete duplicado no mesmo domingo nem em domingo de conferência |
| RF-02 | Listar aniversariantes da lista de chamada do dia | Could | `getTodayCallListBirthdays` retorna membros elegíveis com aniversário na data atual |
| RF-03 | Solicitar permissão e sincronizar Push VAPID com fallback seguro | Should | Sem VAPID retorna `awaiting_vapid`; com VAPID persiste em `/api/notifications/push/subscribe` |

## Requisitos Não Funcionais

| Tipo | Requisito inferido | Evidência no código | Confiança |
|------|--------------------|---------------------|-----------|
| Segurança | Sanitização de URLs de clique em notificações (`sanitizeNotificationUrl`) | `lib/services/pwa-notifications.ts:55`, `public/sw.js:10-15` | 🟢 |

> Inferido a partir do código. Validar política de disparo real de push server-side caso seja ativado na Fase `02`/`03`.

## Critérios de Aceitação

```gherkin
Dado uma unidade em domingo com conferência da estaca configurada
Quando `evaluateUnitSacramentAttendanceReminders` avalia lembretes
Então o lembrete comum de frequência é suprimido conforme `getSundayConferenceException`

Dado uma URL externa malformada passada no payload de notificação
Quando `sanitizeNotificationPath` / `sanitizeNotificationUrl` processa o destino
Então descarta a origem externa e redireciona com segurança para `/`
```

## Prioridade (MoSCoW)

| Requisito | MoSCoW | Justificativa |
|-----------|--------|---------------|
| RF-01, RF-03 | Should | Lembretes operacionais semanais e base Web Push |
| RF-02 | Could | Acompanhamento e ministração aos membros da lista de chamada |

> Prioridade inferida por frequência de chamada e posição na cadeia de dependências.

## Rastreabilidade de Código

| Arquivo | Função / Classe | Cobertura |
|---------|-----------------|-----------|
| `lib/services/unit-notifications.ts` | `evaluateUnitSacramentAttendanceReminders`, `getSundayConferenceException`, `getTodayCallListBirthdays` | 🟢 |
| `lib/services/pwa-notifications.ts` | `syncPushSubscription`, `requestNotificationPermissionAndSync`, `sanitizeNotificationUrl` | 🟢 |
| `components/unit/UnitNotificationsRunner.tsx` | Executor de lembretes na área da unidade | 🟢 |
| `components/stake/StakeSundayCompletionNotifier.tsx` | Notificador de conclusão dominical na estaca | 🟢 |
