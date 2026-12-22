---
schemaVersion: 1
generatedAt: "2026-12-21T22:50:00-03:00"
reversa:
  version: "1.3.6"
kind: migration_brief
producedBy: orchestrator
---

# Migration Brief — Contagem+

> Documento de critério de migração baseado exclusivamente nas especificações de `_reversa_sdd/` e no fechamento local (`01.14`, commit `8ae4223`).
> Não contém dados reais, segredos nem criação de recursos em nuvem.

## Objetivo da migração

Transicionar o **Contagem+** da persistência local-first atual (`LocalStorage` + filesystem efêmero `.data/` + autenticação client-side) para uma arquitetura segura, persistente e multi-dispositivo baseada em **GitHub privado, Supabase (PostgreSQL, Auth, Storage, RLS) e Vercel**, preservando integralmente:

- todas as funcionalidades existentes (Estaca, Conselho, Sumo Conselho, Unidade, Frequência, Atas Sacramentais, Membros, Famílias, Chamados, Coordenação Missionária, Conferências, Formulários Públicos, Indicadores, Exportações PDF/Excel e PWA offline);
- todas as regras de negócio, invariantes históricos e snapshots;
- os papéis, escopos e níveis de acesso existentes (sem inventar cargos nem ampliar permissões);
- a identidade visual Material Design 3 em modo claro e navegação mobile-first.

## Métricas de sucesso

- **Paridade funcional:** `100%` dos `748/748` testes em `test:logic` e `53/53+` em `test:reference` preservados.
- **Integridade de migração:** `0` registros perdidos e `0` divergências em contagens/somas de presenças, visitantes e atas após reconciliação automática.
- **Isolamento de segurança (RLS):** `0` vazamentos cross-unit, cross-stake ou cross-scope na matriz completa de testes RLS (positivo e negativo) para os 5 perfis existentes.
- **Idempotência e concorrência:** dupla importação gera `0` duplicatas; edição simultânea retorna `409 Conflict` explícito sem sobrescrita silenciosa.
- **Build e operação:** `npm ci` + `next build` limpos na Vercel Preview; funcionamento offline de leitura, rascunho de frequência e fila de sincronização idempotente validados.
- **Privacidade:** `0` segredos reais no Git e `0` dados pessoais reais em ambientes de teste ou Preview.

## Restrições

- **Segurança e dados:** proibido enviar dados reais para testes, Preview ou repositório Git. Backup manual do `LocalStorage` real (`00.02`) é pré-requisito da migração real (`02.05`).
- **Autorização:** proibido inventar cargos ou ampliar permissões além do documentado em `_reversa_sdd/permissions.md`.
- **Arquitetura:** manter `next@16.4.6`, React `19.3.0`, TypeScript `5.9.3`, Tailwind CSS `4.3.3` e `lib/analytics/*` + `lib/export/*` como módulos puros.
- **Escopo da etapa `02.01`:** somente planejamento e especificação; nenhum recurso na nuvem, instalação de pacotes ou alteração de código de produção nesta etapa.

## Fatores de risco conhecidos

- **Limite de `~5 MB` e ITP (7 dias iOS Safari)** no `LocalStorage` atual até a conclusão de `02.05`.
- **Autenticação legada insegura** (`auth_user` e `hashPassword` determinístico) que não deve ser migrada — contas devem ser provisionadas/ativadas no Supabase Auth (`02.04`).
- **IDs textuais prefixados legados** (`stake_*`, `unit_*`, `m_*`, `s_*`, etc.) referenciados em snapshots históricos (`rosterSnapshot`, `identifiedVisitorIds`, `unitDirectorySnapshot`) exigindo mapeamento determinístico `legacy_id → uuid`.
- **Persistência `.data/` e rate limiter em memória** incompatíveis com Vercel Serverless (`02.05`/`02.08`).
- **Chaves paralelas fora de `DbData`** (escalas mensais, overrides de guias/mordomias e preferências de notificação).

## Stakeholders

| Papel | Responsabilidade na migração |
| --- | --- |
| Proprietário do projeto / Usuário | Aprovar decisões `DEC-01`..`DEC-06`, executar backup manual `00.02`, autorizar criação de recursos (GitHub privado, Supabase, Vercel) e validar cutover |
| Agente de execução / IA | Gerar especificações, implementar migrações/RLS/repositórios em passos controlados, executar testes automatizados e manter governança de segredos/dados sintéticos |

## Stack alvo

- **Linguagem:** TypeScript `5.9.3` (Node.js `22+`)
- **Framework:** Next.js `16.4.6` (App Router, Route Handlers / Server Actions) + React `19.3.0` + Tailwind CSS `4.3.3` (MD3 light-first)
- **Repositório / CI:** GitHub privado + GitHub Actions (`tsc`, `lint`, `test`, `build`, Gitleaks, Opengrep)
- **Banco / Auth / Storage:** Supabase (PostgreSQL 16+ com `ENABLE` + `FORCE ROW LEVEL SECURITY`, Supabase Auth JWT HttpOnly/SSR, Supabase Storage)
- **Hospedagem:** Vercel (ambientes isolados **Preview** e **Produção**)
- **Offline / PWA:** Service Worker `v4` (`public/sw.js`) + rascunhos locais (`attendance-draft.ts`) + fila `outbox` idempotente (`02.06`/`02.07`)

## Escopo declarado

- **Incluído:** todos os módulos de `_reversa_sdd/` (Estaca, Conselho, Sumo Conselho, Unidade, Frequência, Atas, Membros, Famílias, Chamados, Coordenação Missionária, Conferências, Formulários Públicos, Notificações/Preferências, Guias/Mordomias/Escalas, Indicadores e Exportações PDF/Excel).
- **Excluído nesta etapa (`02.01`):** criação de projetos na nuvem, `git push`, instalação de `@supabase/supabase-js`, envio de dados reais, reescrita de UI ou criação de novos cargos/funcionalidades.
