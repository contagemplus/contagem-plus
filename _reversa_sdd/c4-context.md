# Diagrama C4 — Contexto (Nível 1) — Contagem+ 🟢 CONFIRMADO

```mermaid
flowchart TB
    U1["Lider da Unidade (Ala / Ramo / Missao)"]
    U2["Usuario Restrito (Coordenacao Missionaria)"]
    U3["Sumo Conselheiro (Estaca)"]
    U4["Presidencia / Secretario da Estaca"]
    U5["Visitante / Membro Publico (Link de Conferencia)"]

    SYS["Contagem+ (Next.js 16 App Router + PWA)"]

    EXT_LS["Navegador: LocalStorage e Service Worker"]
    EXT_GF["Google Fonts (Roboto + Material Symbols)"]
    EXT_PUSH["Provedor Web Push VAPID (Opcional / HTTPS)"]

    U1 -- "Lanca frequencia, atas, membros, coordenacao e exporta PDF/XLSX" --> SYS
    U2 -- "Conduz reunioes guiadas e acoes missionarias" --> SYS
    U3 -- "Acompanha unidades, conselho, mordomias e coordenacao" --> SYS
    U4 -- "Gerencia contas, unidades, reorganizacoes, escalas e conferências" --> SYS
    U5 -- "Preenche confirmacao de presenca via token" --> SYS

    SYS -- "Persiste DbData, atas e cache offline" --> EXT_LS
    SYS -- "Carrega fontes e icones" --> EXT_GF
    SYS -. "Registra e envia push quando VAPID configurado" .-> EXT_PUSH
```
