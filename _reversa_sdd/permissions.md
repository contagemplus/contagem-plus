# Matriz de Permissões e Autorização (RBAC/ACL) — Contagem+ (Fase 3: Detective)

- **Versão de referência:** commit `5e18644`
- **Fontes:** `lib/auth/permissions.ts`, `lib/services/account-permissions.ts`, `lib/server/conference-forms-security.ts`, `app/api/**`
- **Escala de confiança:** 🟢 CONFIRMADO | 🟡 INFERIDO | 🔴 LACUNA

---

## 1. Papéis, Escopos e Níveis de Acesso 🟢 CONFIRMADO

| Dimensão | Valores possíveis | Regra de resolução |
|---|---|---|
| **Papel base (`User.role`)** | `'estaca'` \| `'unidade'` | Usado por `Policies` (`lib/auth/permissions.ts:11-83`) e validação de sessão. |
| **Chamado na Estaca** | Presidência/Secretário (`isStakePresidencyOrSecretaryTitle`) vs. Sumo Conselho (`isHighCouncilTitle`) | Define o perfil padrão de cards em `buildDefaultPermissionsForAccount`. |
| **Modo de acesso (`accessMode`)** | `'geral'` \| `'restrito'` | Presidência inicia em `'geral'`; Sumo Conselho e Unidade iniciam em `'restrito'`. |
| **Escopo na Unidade (`unitAccessScope`)** | `'full'` \| `'missionary_coordination'` | Contas `'unidade'` com `'missionary_coordination'` só acessam `/unidade/membros/missao*`. |
| **Nível por card (`ModuleCardAccessLevel`)** | `'alterar'` \| `'visualizar'` \| `'indisponivel'` | Aplicado granularmente aos 8 cards de `conselho` e 5 cards de `gestao`. |

---

## 2. Matriz Padrão por Perfil (`buildDefaultPermissionsForAccount`) 🟢 CONFIRMADO

Fonte: `lib/services/account-permissions.ts:22-104,196-288`.

### 2.1 Módulo Conselho (`CONSELHO_MODULE_CARDS`)

| Card (`id`) | Presidência / Secretário Estaca | Sumo Conselheiro | Líder Unidade (`full`) | Unidade (`missionary_coordination`) |
|---|---|---|---|---|
| `reuniao_sumo` | `alterar` | `visualizar` | `indisponivel` | `indisponivel` |
| `coordenacao_missionaria` | `alterar` | **`alterar`** *(exceção padrão)* | `indisponivel` | `indisponivel` |
| `lideranca` | `alterar` | `visualizar` | `indisponivel` | `indisponivel` |
| `guia` | `alterar` | `visualizar` | `indisponivel` | `indisponivel` |
| `escalas` | `alterar` | `visualizar` | `indisponivel` | `indisponivel` |
| `conferencias` | `alterar` | `visualizar` | `indisponivel` | `indisponivel` |
| `conferencias_unidades` | `alterar` | `visualizar` | `indisponivel` | `indisponivel` |
| `mordomias` | `alterar` | `visualizar` | `indisponivel` | `indisponivel` |

*(Observação: contas `'estaca'` podem ter cards customizados em `account.permissions.modules`; contas `'unidade'` sempre retornam aos padrões restritos em `resolveAccountPermissions`.)*

### 2.2 Módulo Gestão (`GESTAO_MODULE_CARDS`)

| Card (`id`) | Presidência / Secretário Estaca | Sumo Conselheiro | Conta Unidade |
|---|---|---|---|
| `frequencia_retroativa` | `alterar` | `indisponivel` | `indisponivel` |
| `gerenciamento_contas` | `alterar` | `indisponivel` | `indisponivel` |
| `unidades_estaca` | `alterar` | `indisponivel` | `indisponivel` |
| `grupos_vinculados` | `alterar` | `indisponivel` | `indisponivel` |
| `base_dados_backup` | `alterar` | `indisponivel` | `indisponivel` |

### 2.3 Acesso às Unidades e Rotas Operacionais

| Capacidade | Presidência / Secretário Estaca | Sumo Conselheiro | Unidade (`full`) | Unidade (`missionary_coordination`) |
|---|---|---|---|---|
| Ver/gerenciar Estaca (`Policies.canManageStake`) | ✅ | ⚠️ Conforme cards/função | ❌ | ❌ |
| Visitar qualquer unidade (`canAccessAllStakeUnits`) | ✅ | ❌ (apenas unidade(s) responsável(is) se `unitFullAccess`) | ❌ | ❌ |
| Home inicial (`getHomePathForUser`) | `/estaca/*` | `/estaca/sumo` (ou início estaca) | `/unidade/dashboard` | `/unidade/membros/missao` |
| Frequência, Atas, Membros, Dados da Unidade | ✅ (via troca de contexto) | ✅ (na unidade designada, se `unitFullAccess`) | ✅ (própria `unitId`) | ❌ (bloqueado por `isAllowedPathForMissionaryOnlyUser`) |

---

## 3. Autorização nas Rotas de API (`app/api/`) 🟢 CONFIRMADO

| Endpoint | Métodos | Mecanismo de Autorização / Proteção | Lacuna / Risco Atual |
|---|---|---|---|
| `/api/conference-forms/session` | `POST`, `DELETE` | Valida `sec-fetch-site` same-origin/same-site + `isAuthorizedStakeManagerRole(body.role)` e emite cookie `cf_admin_session` (`httpOnly`, `sameSite: lax`, HMAC-SHA256, 12h). | 🔴 **LACUNA:** Aceita `userId` e `role` declarados pelo cliente no JSON porque não há banco de usuários no servidor ainda. |
| `/api/conference-forms` | `GET` | `verifyAdminSessionCookie(request)` | Depende da emissão de sessão acima. |
| `/api/conference-forms` | `POST`, `DELETE` | `verifyAdminSessionCookie(request, { requireManage: true })` | Depende da emissão de sessão acima. |
| `/api/conference-forms/upload` | `POST` | `verifyAdminSessionCookie(..., { requireManage: true })` + `detectImageMimeFromBuffer` (magic bytes JPEG/PNG/WebP) | Armazena em `.data/uploads/` (efêmero em serverless). |
| `/api/conference-forms/image/[filename]` | `GET` | Validação estrita de nome (`SAFE_IMAGE_FILENAME_REGEX`) contra path traversal | Público para exibição do cabeçalho/OG do formulário. |
| `/api/conference-forms/[token]` | `GET`, `POST` | Público; `GET` projeta via `toPublicConferenceForm`; `POST` aplica `checkRateLimit` (`12/min`), honeypot `website` e teto de `15` pessoas | Rate limit em `Map` em memória (não compartilhado entre instâncias). |
| `/api/conference-forms/[token]/members` | `GET` | Busca controlada de diretório para autocompletar no formulário público | 🟢 **CONFIRMADO (projeção mínima):** `searchServerFormDirectory` (`lib/server/conference-forms-store.ts:145-164`) retorna apenas `{ ref, fullName }` (sem IDs nem gênero), exigindo `unit` + `q.length >= 3`, limite `6` e rate limit `30 req/min`. Decisão de privacidade em `questions.md#pergunta-5`. |
| `/api/conference-forms/[token]/og` & `/suggest-organization` | `GET` / `POST` | Público por token do formulário | — |
| `/api/notifications/push/subscribe` | `GET`, `POST`, `DELETE` | `GET` retorna presença de `NEXT_PUBLIC_VAPID_PUBLIC_KEY`; `POST`/`DELETE` validam payload de inscrição | 🔴 **LACUNA:** Não exige sessão autenticada no endpoint `POST`/`DELETE` no estado atual `LocalStorage`. |
