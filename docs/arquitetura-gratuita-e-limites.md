# Arquitetura Gratuita Permanente e Limites de Planos — Contagem+

O **Contagem+** foi projetado para operar permanentemente em **custo `$0`**, usando exclusivamente **Supabase Free**, **Vercel Hobby** e **GitHub Free**. Nenhuma etapa, auditoria ou evolução deve solicitar upgrades, assinaturas, add-ons pagos ou criar dependência de recursos exclusivos de planos pagos.

## 1. Matriz de segurança com recursos 100% gratuitos

| Controle | Implementação gratuita adotada | Status |
|---|---|---|
| **RLS e isolamento entre estacas/unidades** | `45/45` tabelas com `ENABLE + FORCE RLS`, `167` políticas, `4/4` RPCs `SECURITY INVOKER` com `search_path = ''`, validação cross-unit (`23503`) em `save_attendance_session_atomic`, delegação explícita `DEC-01`, bucket `conference-assets` privado, `0` grants para `anon`. | Ativo |
| **Autenticação e autorização server-side** | Supabase Auth (`50.000 MAU` grátis) + `proxy.ts` protegendo rotas/APIs + `/auth/callback` (PKCE/OTP anti-*Open Redirect*) + `resolveServerSession()` validando perfil `active`, papel, `stake_id` e delegações no servidor (zero confiança em claims do cliente). | Ativo |
| **MFA TOTP (`aal2`)** | MFA por aplicativo autenticador (TOTP) é **gratuito no Supabase Auth**. `evaluatePrivilegedMfaRequirement()` já marca `requiredForProduction: true` para `estaca`/`geral` (fluxo de adesão/enforcement será validado em `03.02`). | Base pronta |
| **Política de senhas (substituto gratuito de *Leaked Password Protection*)** | `Leaked Password Protection` (verificação nativa HIBP) **exige Supabase Pro (`N/A` no plano Free)**. Compensado por `lib/security/password-policy.ts`: mínimo `10` caracteres, máximo `128`, combinação de **3 de 4 classes**, bloqueio de sequências/repetições, denylist local/server-side de senhas comuns/vazadas (PT-BR/EN/domínio) e bloqueio de e-mail/usuário dentro da senha. Aplicado no servidor em `handleAcceptInvite`. | Ativo |
| **Recuperação de senha sem depender de SMTP pago** | O SMTP nativo do Supabase Free tem limite estrito de envios/hora. O fluxo `DEC-02` combina autorrecuperação anti-enumeração por e-mail com **link único assistido gerado pelo líder** (`auth.admin.generateLink` + auditoria sem expor senha/token). | Ativo |
| **Rate limiting** | `checkRateLimit()` em memória (`lib/server/conference-forms-security.ts`) + limites nativos gratuitos do Supabase Auth + mitigação DDoS automática da Vercel Hobby. A tabela `public.rate_limit_buckets` já está provisionada no PostgreSQL para rate limiting distribuído sem Redis/Upstash pago (ativação prevista em `03.02`/`03.03`). | Base pronta |
| **Proteção de endpoints e navegador** | Cookies `HttpOnly` + `SameSite=Lax` + `Secure` em HTTPS, proteção CSRF (`Sec-Fetch-Site`), `Cache-Control: no-store` em APIs sensíveis, headers rígidos (`CSP` sem `unsafe-eval`, `HSTS`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `COOP: same-origin`, `Permissions-Policy`) e **Deployment Protection (`ssoProtection`) gratuita** no Vercel Preview. | Ativo |
| **CI/CD e SAST/Segredos** | GitHub Free público com Actions ilimitados em runners Linux padrão, Ruleset `Protecao main` gratuito e 4 checks obrigatórios (`tsc`, `lint`, testes, `build`, `Opengrep`, `Gitleaks`, `npm audit --audit-level=high`). | Ativo |

## 2. Avaliação explícita de *Leaked Password Protection* (indisponível no Free)

- **Situação oficial:** o aviso `WARN` (`auth_leaked_password_protection`) do Supabase Advisor indica recurso exclusivo do **Supabase Pro** (integração nativa HaveIBeenPwned). No **Supabase Free**, esse recurso é **`N/A`** e **não bloqueia** o projeto nem justifica upgrade.
- **Controles gratuitos implementados agora:**
  1. `lib/security/password-policy.ts` (`validatePasswordStrength`) integrado em `handleAcceptInvite`.
  2. Exigência de e-mail único + link único de uso exclusivo (`DEC-02`).
  3. MFA TOTP (`aal2`) gratuito para contas privilegiadas (`estaca`/`geral`).
  4. Rate limiting por IP/identificador no login, recuperação e aceite de convites.
  5. RLS + isolamento estrito por unidade/estaca (mesmo um comprometimento de senha não concede acesso cruzado).
- **Alternativa gratuita opcional avaliada (não ativada por padrão):** consulta *k-anonymity* à API pública `https://api.pwnedpasswords.com/range/<5-hex>` enviando apenas os 5 primeiros caracteres do SHA-1 da senha (nunca a senha nem o hash completo). Mantida **desativada por padrão** para preservar a CSP restrita, evitar dependência de rede externa e manter operação 100% previsível em ambientes gratuitos/offline. Pode ser avaliada como reforço opcional server-side se houver autorização explícita.

## 3. Limites e condições dos planos gratuitos (anti-cobrança e anti-pausa)

### 3.1 Supabase Free (`$0/mês`)
| Recurso | Limite gratuito | Impacto / Mitigação adotada no Contagem+ |
|---|---|---|
| Projetos ativos | **2 projetos** por organização | Reservar 1 para Staging (`ernnndqpnhwprorqiprs`) e 1 futuro para Produção (nunca criar projetos extras desnecessários). |
| Tamanho do banco | **500 MB** por projeto | Ao exceder, o banco entra em modo *read-only*. Dados textuais de frequência ocupam poucos MB; monitorar em `03.04`/`03.06` e manter `audit_logs`/`sync_idempotency_keys` com retenção periódica. |
| File Storage | **1 GB** total | Bucket privado `conference-assets`; validar magic bytes e comprimir/limitar imagens (WebP/JPEG, limite de tamanho em `03.03`). |
| Egress | **5 GB/mês** (+ 5 GB cached) | Paginação, projeções de colunas sem `select *` desnecessário, cache local/outbox e exportações geradas no cliente. |
| Auth MAU | **50.000 MAU/mês** | Folga ampla para uso de estaca/unidades. |
| Pausa por inatividade | **Após 7 dias sem tráfego** | Em uso dominical semanal contínuo o projeto permanece ativo. Em períodos sem uso, o operador pode reativar manualmente no painel (**Restore / Unpause**); documentar runbook em `03.06`. |
| Backups | **Sem backup automático** | Estratégia gratuita obrigatória em `03.06`/`04.01`: `pg_dump` manual periódico + exportação JSON unificada fora do workspace e do Git. |
| Logs | **1 dia** de retenção | Não depender de histórico longo no Supabase; usar auditoria estruturada em `public.audit_logs` para eventos críticos. |
| Recursos indisponíveis | *Leaked Password Protection*, custom session timeouts, PITR | Tratados como `N/A` no plano Free com mitigações locais gratuitas. |

### 3.2 Vercel Hobby (`$0/mês`)
| Recurso | Limite gratuito | Impacto / Mitigação adotada no Contagem+ |
|---|---|---|
| Condição de uso | **Pessoal / não comercial** | Confirmar compatibilidade de uso comunitário/sem fins lucrativos. Sem cartão/excedente pago: se um limite for atingido, a cota aguarda reset em vez de gerar cobrança. |
| Fast Data Transfer | **100 GB/mês** | Assets estáticos leves (Roboto self-hosted, fontes Material Symbols estreitadas, AVIF/WebP). |
| Fast Origin Transfer | **10 GB/mês** | Preferir rotas estáticas/prerenderizadas (maior parte das 79 rotas já é `○ Static`). |
| CDN / Functions | **1M** CDN reqs e **1M** invocações/mês | Folga ampla; evitar polling agressivo. |
| CPU / Memória | **4 CPU-h** / **360 GB-h/mês** | Funções leves, região `gru1` (próxima ao Supabase `sa-east-1`), sem loops pesados. |
| Duração máxima | **300 s** por execução | Operações transacionais rápidas (ms). |
| Deploys / Builds | **100 deploys/dia**, **1 build concorrente**, máx. `45 min` | Build otimizado (~2 min), `.vercelignore` ancorado (`1095` arquivos excluídos), zero deploys automáticos de produção. |
| Runtime logs | **1 hora** de retenção | Para diagnóstico imediato; não depender de retenção longa ou Log Drains pagos. |
| Recursos indisponíveis | *Page Integrity* ($200/mês), Password Protection extra, Log Drains pagos | `N/A` no Hobby; usar CSP estrita + `ssoProtection` gratuita em Preview. |

### 3.3 GitHub Free (`$0/mês`)
| Recurso | Limite gratuito | Impacto / Mitigação adotada no Contagem+ |
|---|---|---|
| Actions (repo público) | **Ilimitado** em runners Linux padrão | `contagemplus/contagem-plus` é público sem dados reais nem segredos. |
| Actions (repo privado) | Allowance mensal de ~$12 (~2.000 min Linux) | Não aplicável enquanto mantido público; caso mude para privado, jobs continuam bloqueando ao atingir a cota (sem cobrança sem método de pagamento). |
| Cache / Artefatos | **10 GB** cache / **500 MB** artefatos | CI usa apenas cache `npm` e não publica artefatos pesados. |
| Rulesets / proteção de branch | **Gratuito em repo público** | Ruleset `Protecao main` (`30219497`) ativo exigindo PR + 4 status checks obrigatórios. |

## 4. Recursos pagos explicitamente excluídos do projeto
- Supabase Pro (`$25/mês`), PITR, Read Replicas, *Leaked Password Protection* nativo.
- Vercel Pro (`$20+/mês`), *Page Integrity* (`$200/mês`), Log Drains pagos, Skew/Password Protection pagos.
- GitHub Team / Enterprise / GHAS pago.
- Bancos de cache/rate limit externos pagos (ex.: Upstash Redis pago) — usar PostgreSQL (`public.rate_limit_buckets`) quando necessário.
