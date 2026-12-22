---
schemaVersion: 1
generatedAt: "2026-12-21T22:50:00-03:00"
reversa:
  version: "1.3.6"
kind: topology_decision
producedBy: designer
---

# Decisão de Topologia — Contagem+

## Topologia escolhida: `preservar` (aditiva)

Preservar integralmente a estrutura atual validada em `01.13`, adicionando apenas as fronteiras mínimas de banco e nuvem.

## Árvore alvo

```text
contagem+/
├── app/                         # Preservado (App Router, layouts, rotas, API routes)
│   └── api/                     # Migrado gradualmente de .data/ para Supabase + RLS
├── components/                  # Preservado (Design System MD3 + domínio)
├── lib/
│   ├── analytics/               # Preservado (funções puras)
│   ├── export/                  # Preservado (PDF/Excel puros)
│   ├── hooks/                   # Preservado + novos hooks de query/outbox
│   ├── server/                  # Substituir .data/ e Map em memória por Supabase/Postgres
│   ├── services/                # Adaptar gradualmente para consumir repositórios
│   ├── storage/                 # Preservado (driver local, rascunhos, backup v2, validação)
│   ├── supabase/                # NOVO (02.03/02.04): client browser, server SSR, middleware/proxy
│   └── repositories/            # NOVO (02.05): contratos e implementações local vs. supabase
├── public/                      # Preservado (manifest.json, sw.js v4, offline.html, ícones)
├── styles/                      # Preservado (design-tokens.css)
├── supabase/                    # NOVO (02.03): config, migrations SQL, seeds sintéticos, testes RLS
├── tests/
│   ├── reference/               # Preservado (contratos, regressões, segurança, PWA)
│   └── integration/             # NOVO (02.03–02.07): testes RLS, migração, OCC e outbox
├── .github/workflows/           # NOVO (02.02): CI (tsc, lint, test, build, Gitleaks, Opengrep)
├── _reversa_sdd/                # Preservado + migration/
└── docs/                        # Preservado
```
