# Política de Segurança — Contagem+

## Escopo e Versão Suportada

Apenas a branch principal (`main`) recebe correções de segurança e atualizações contínuas.

| Branch / Versão | Suporte de Segurança |
| --- | --- |
| `main` | Ativo |
| Outras branches / previews | Sem garantia de suporte contínuo |

## Como Reportar uma Vulnerabilidade

**Não abra issues públicas** para relatar falhas de segurança, exposição de dados ou problemas de autenticação/autorização.

Utilize o canal privado **GitHub Security Advisories** (*Private Vulnerability Reporting*) deste repositório:
- Aba **Security** → **Advisories** → **Report a vulnerability**.

Ao relatar, inclua:
- Descrição objetiva do problema e do impacto potencial;
- Passos para reproduzir **exclusivamente com dados sintéticos**;
- Evidências redigidas (sem tokens, chaves, cookies, endereços reais ou dados pessoais).

## Privacidade e Proteção de Dados (LGPD)

Este repositório é **público** e contém exclusivamente código-fonte, migrations, documentação técnica e dados sintéticos de teste.
- Nunca envie ou publique nomes reais, contatos, frequência, notas de acompanhamento, backups, arquivos `.env*` ou segredos em issues, PRs ou comentários.
- Qualquer ocorrência com suspeita de exposição acidental de segredo ou dado pessoal deve ser tratada imediatamente via reporte privado e revogação/rotação da credencial afetada.

## Controles Compensatórios ($0 Free-Tier)

O Contagem+ opera em custo `$0` sobre GitHub Free, Supabase Free e Vercel Hobby:
- O recurso pago *Leaked Password Protection* (HIBP nativo do Supabase Auth) é indisponível no plano Free; por isso, é compensado por política forte de senha e denylist local/server-side (`lib/security/password-policy.ts`), MFA TOTP (`aal2`), rate limiting distribuído em Postgres, `proxy.ts` server-side e RLS/FORCE RLS em todas as tabelas de `public`.
- A verificação contínua do repositório é feita via GitHub Actions (TypeScript, ESLint, testes automatizados de referência/lógica/banco, Gitleaks com histórico completo, Opengrep, `npm audit`, `verify-public-repo-safety.mjs` e `verify-ai-workspace-hygiene-03.11.mjs`).
