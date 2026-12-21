# Diagrama C4 — Componentes (Nível 3) — Contagem+ 🟢 CONFIRMADO

```mermaid
flowchart LR
    UI["Paginas App Router (app/(app)/unidade/*, app/(app)/estaca/*, publicas)"]
    DS["Design System MD3 (components/design-system/*, styles/design-tokens.css)"]
    AUTH["Auth e RBAC (AuthProvider, lib/auth/permissions.ts, account-permissions.ts, access-switching.ts)"]
    SVC["Servicos de Dominio (lib/services/*, lib/attendance-*.ts)"]
    DB["LocalStorageDB + OCC (lib/storage.ts, useDbSubscribe)"]
    ANA["Motor Analitico Puro (lib/analytics/*)"]
    EXP["Exportacao PDF/Excel (lib/export/reports/*, pdf/*, excel/*)"]
    SEC["Seguranca e Stores Server-Side (lib/server/conference-forms-security.ts, *-store.ts)"]

    UI --> DS
    UI --> AUTH
    UI --> SVC
    UI --> EXP
    SVC --> DB
    SVC --> ANA
    EXP --> ANA
    EXP --> DB
    UI -- "APIs /api/conference-forms e /api/notifications/push" --> SEC
```
