# Diagrama C4 — Containers (Nível 2) — Contagem+ 🟢 CONFIRMADO

```mermaid
flowchart TB
    Browser["Navegador do Usuario"]

    subgraph Client["Camada Cliente (SPA + PWA)"]
        SPA["Aplicacao Web React 19 / Next.js Client (app/, components/, lib/)"]
        SW["Service Worker PWA (public/sw.js - Cache contagem-plus-v3)"]
        LS["Browser Storage (LocalStorage: contagem_plus_data_v3, contagem_atas_sacramentais, auth_user + SessionStorage)"]
    end

    subgraph Server["Camada Servidor Next.js (Node.js Standalone)"]
        API["Route Handlers (app/api/conference-forms/*, app/api/notifications/push/subscribe)"]
        FS["Sistema de Arquivos Local (.data/conference-forms.json, .data/uploads/, .data/push-subscriptions.json, .session-secret)"]
    end

    Browser --> SPA
    SPA -- "Leitura/escrita reativa, transacoes OCC" --> LS
    SPA -- "Cache offline Stale-While-Revalidate (producao)" --> SW
    SPA -- "Fetch JSON / FormData / Cookie cf_admin_session" --> API
    API -- "Escrita atomica .tmp + rename" --> FS
```
