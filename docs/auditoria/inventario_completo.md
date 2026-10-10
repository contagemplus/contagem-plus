# CONTAGEM+ — INVENTÁRIO COMPLETO DO APLICATIVO (ETAPA 1)

> **Data de Geração:** Outubro/2026  
> **Status:** Concluído com Base Factual no Código-Fonte  

---

## 1. Resumo Quantitativo Geral

| Categoria de Artefato | Total Mapeado | Observações |
| :--- | :---: | :--- |
| **Rotas e Páginas (`page.tsx`)** | **72** | 16 na Unidade, 52 na Estaca, 4 Gerais/Auth. |
| **Layouts (`layout.tsx`)** | **4** | Raiz, (app) compartilhado e aninhados. |
| **Componentes React (`components/**`)** | **230** | Organizados em 18 diretórios temáticos. |
| **Serviços de Domínio (`lib/services/*.ts`)** | **30** | Regras de negócio, cálculos e integrações. |
| **Arquivos de Teste (`lib/**/*.test.ts*`)** | **61** | 476 testes executados e validados na suíte ativa. |

---

## 2. Inventário da Área da Unidade (16 Páginas)

A Área da Unidade atende bispados, secretários e líderes locais com foco em operações locais e dominicais.

| Rota | Arquivo Fonte | Linhas | Tipo | Serviços Conectados | Estado / Observações |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `/unidade/atas/nova` | [`app/(app)/unidade/atas/nova/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/unidade/atas/nova/page.tsx) | 313 | Client | sacramental-minutes | ✅ Concluído |
| `/unidade/atas` | [`app/(app)/unidade/atas/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/unidade/atas/page.tsx) | 2100 | Client | sacramental-minutes | ✅ Concluído |
| `/unidade/atas/[id]/editar` | [`app/(app)/unidade/atas/[id]/editar/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/unidade/atas/[id]/editar/page.tsx) | 1371 | Client | sacramental-minutes | ✅ Concluído |
| `/unidade/atas/[id]` | [`app/(app)/unidade/atas/[id]/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/unidade/atas/[id]/page.tsx) | 969 | Client | sacramental-minutes | ✅ Concluído |
| `/unidade/dados` | [`app/(app)/unidade/dados/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/unidade/dados/page.tsx) | 11 | Client | LocalStorage direto | ✅ Concluído |
| `/unidade/dashboard` | [`app/(app)/unidade/dashboard/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/unidade/dashboard/page.tsx) | 11 | Client | LocalStorage direto | ✅ Concluído |
| `/unidade/frequencia` | [`app/(app)/unidade/frequencia/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/unidade/frequencia/page.tsx) | 455 | Client | LocalStorage direto | ✅ Concluído |
| `/unidade/frequencia/[id]/detalhes` | [`app/(app)/unidade/frequencia/[id]/detalhes/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/unidade/frequencia/[id]/detalhes/page.tsx) | 403 | Client | sacramental-minutes | ✅ Concluído |
| `/unidade/frequencia/[id]` | [`app/(app)/unidade/frequencia/[id]/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/unidade/frequencia/[id]/page.tsx) | 1298 | Client | groups | ✅ Concluído |
| `/unidade/membros/chamados` | [`app/(app)/unidade/membros/chamados/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/unidade/membros/chamados/page.tsx) | 600 | Client | callings | ✅ Concluído |
| `/unidade/membros/familias` | [`app/(app)/unidade/membros/familias/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/unidade/membros/familias/page.tsx) | 259 | Client | families | ✅ Concluído |
| `/unidade/membros` | [`app/(app)/unidade/membros/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/unidade/membros/page.tsx) | 404 | Client | attendance-filter | ✅ Concluído |
| `/unidade/membros/[id]/historico` | [`app/(app)/unidade/membros/[id]/historico/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/unidade/membros/[id]/historico/page.tsx) | 794 | Client | LocalStorage direto | ✅ Concluído |
| `/unidade/membros/[id]` | [`app/(app)/unidade/membros/[id]/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/unidade/membros/[id]/page.tsx) | 859 | Client | LocalStorage direto | ✅ Concluído |
| `/unidade/perfil/editar` | [`app/(app)/unidade/perfil/editar/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/unidade/perfil/editar/page.tsx) | 10 | Server | LocalStorage direto | ✅ Concluído |
| `/unidade/perfil` | [`app/(app)/unidade/perfil/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/unidade/perfil/page.tsx) | 11 | Server | LocalStorage direto | ✅ Concluído |

---

## 3. Inventário da Área da Estaca (52 Páginas)

A Área da Estaca concentra a liderança geral (Presidência da Estaca, Sumo Conselho, Secretários da Estaca, Gestão de Unidades e Reorganizações).

| Rota | Arquivo Fonte | Linhas | Tipo | Serviços Conectados | Estado / Observações |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `/estaca/conselho/bases` | [`app/(app)/estaca/conselho/bases/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/conselho/bases/page.tsx) | 21 | Server | LocalStorage direto | ✅ Concluído |
| `/estaca/conselho/conferencias/historico` | [`app/(app)/estaca/conselho/conferencias/historico/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/conselho/conferencias/historico/page.tsx) | 36 | Client | stake-conferences | ✅ Concluído |
| `/estaca/conselho/conferencias` | [`app/(app)/estaca/conselho/conferencias/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/conselho/conferencias/page.tsx) | 26 | Server | LocalStorage direto | ✅ Concluído |
| `/estaca/conselho/guia` | [`app/(app)/estaca/conselho/guia/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/conselho/guia/page.tsx) | 24 | Server | LocalStorage direto | ✅ Concluído |
| `/estaca/conselho/historico-unidades` | [`app/(app)/estaca/conselho/historico-unidades/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/conselho/historico-unidades/page.tsx) | 27 | Server | LocalStorage direto | ✅ Concluído |
| `/estaca/conselho/membros` | [`app/(app)/estaca/conselho/membros/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/conselho/membros/page.tsx) | 25 | Server | LocalStorage direto | ✅ Concluído |
| `/estaca/conselho/membros/[id]` | [`app/(app)/estaca/conselho/membros/[id]/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/conselho/membros/[id]/page.tsx) | 17 | Server | stake-council-responsibilities | ✅ Concluído |
| `/estaca/conselho` | [`app/(app)/estaca/conselho/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/conselho/page.tsx) | 82 | Server | LocalStorage direto | ✅ Concluído |
| `/estaca/conta` | [`app/(app)/estaca/conta/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/conta/page.tsx) | 6 | Server | LocalStorage direto | ✅ Concluído |
| `/estaca/dados` | [`app/(app)/estaca/dados/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/dados/page.tsx) | 14 | Server | LocalStorage direto | ✅ Concluído |
| `/estaca/dashboard` | [`app/(app)/estaca/dashboard/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/dashboard/page.tsx) | 6 | Server | LocalStorage direto | ✅ Concluído |
| `/estaca/gestao/contas/editar` | [`app/(app)/estaca/gestao/contas/editar/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/gestao/contas/editar/page.tsx) | 1050 | Client | account-management | ✅ Concluído |
| `/estaca/gestao/contas/novo` | [`app/(app)/estaca/gestao/contas/novo/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/gestao/contas/novo/page.tsx) | 1063 | Client | account-management, stakes | ✅ Concluído |
| `/estaca/gestao/contas` | [`app/(app)/estaca/gestao/contas/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/gestao/contas/page.tsx) | 407 | Client | account-management | ⚠️ Parcial ("Em breve") |
| `/estaca/gestao/contas/recuperar` | [`app/(app)/estaca/gestao/contas/recuperar/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/gestao/contas/recuperar/page.tsx) | 418 | Client | account-management | ✅ Concluído |
| `/estaca/gestao/frequencia-retroativa` | [`app/(app)/estaca/gestao/frequencia-retroativa/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/gestao/frequencia-retroativa/page.tsx) | 348 | Client | retroactive-attendance | ✅ Concluído |
| `/estaca/gestao` | [`app/(app)/estaca/gestao/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/gestao/page.tsx) | 12 | Server | LocalStorage direto | ✅ Concluído |
| `/estaca/gestao/unidades` | [`app/(app)/estaca/gestao/unidades/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/gestao/unidades/page.tsx) | 2110 | Client | stake-management | ✅ Concluído |
| `/estaca/gestao/unidades/reorganizacoes` | [`app/(app)/estaca/gestao/unidades/reorganizacoes/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/gestao/unidades/reorganizacoes/page.tsx) | 323 | Client | LocalStorage direto | ✅ Concluído |
| `/estaca/gestao/unidades/reorganizar` | [`app/(app)/estaca/gestao/unidades/reorganizar/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/gestao/unidades/reorganizar/page.tsx) | 1245 | Client | stake-management, unit-reorganization, unit-history | ✅ Concluído |
| `/estaca/gestao/unidades/[id]` | [`app/(app)/estaca/gestao/unidades/[id]/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/gestao/unidades/[id]/page.tsx) | 8 | Server | LocalStorage direto | ✅ Concluído |
| `/estaca/inicio` | [`app/(app)/estaca/inicio/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/inicio/page.tsx) | 311 | Client | stake-home | ✅ Concluído |
| `/estaca/inicio/unidades/[id]` | [`app/(app)/estaca/inicio/unidades/[id]/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/inicio/unidades/[id]/page.tsx) | 12 | Server | LocalStorage direto | ✅ Concluído |
| `/estaca/inicio/unidades/[id]/perfil` | [`app/(app)/estaca/inicio/unidades/[id]/perfil/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/inicio/unidades/[id]/perfil/page.tsx) | 12 | Server | LocalStorage direto | ✅ Concluído |
| `/estaca` | [`app/(app)/estaca/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/page.tsx) | 6 | Server | LocalStorage direto | ✅ Concluído |
| `/estaca/sumo/conferencias/nova` | [`app/(app)/estaca/sumo/conferencias/nova/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/sumo/conferencias/nova/page.tsx) | 35 | Client | stake-conferences | ✅ Concluído |
| `/estaca/sumo/conferencias` | [`app/(app)/estaca/sumo/conferencias/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/sumo/conferencias/page.tsx) | 112 | Client | stake-conferences | ✅ Concluído |
| `/estaca/sumo/conferencias/[id]/frequencia` | [`app/(app)/estaca/sumo/conferencias/[id]/frequencia/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/sumo/conferencias/[id]/frequencia/page.tsx) | 39 | Client | stake-conferences | ✅ Concluído |
| `/estaca/sumo/conferencias/[id]/gerenciar` | [`app/(app)/estaca/sumo/conferencias/[id]/gerenciar/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/sumo/conferencias/[id]/gerenciar/page.tsx) | 233 | Client | stake-conferences | ✅ Concluído |
| `/estaca/sumo/conferencias/[id]` | [`app/(app)/estaca/sumo/conferencias/[id]/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/sumo/conferencias/[id]/page.tsx) | 135 | Client | stake-conferences | ✅ Concluído |
| `/estaca/sumo/conferencias/[id]/programacao` | [`app/(app)/estaca/sumo/conferencias/[id]/programacao/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/sumo/conferencias/[id]/programacao/page.tsx) | 36 | Client | stake-conferences | ✅ Concluído |
| `/estaca/sumo/conferencias/[id]/resumo` | [`app/(app)/estaca/sumo/conferencias/[id]/resumo/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/sumo/conferencias/[id]/resumo/page.tsx) | 90 | Client | stake-conferences | ✅ Concluído |
| `/estaca/sumo/conferencias/[id]/transmisao` | [`app/(app)/estaca/sumo/conferencias/[id]/transmisao/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/sumo/conferencias/[id]/transmisao/page.tsx) | 58 | Client | stake-conferences | ✅ Concluído |
| `/estaca/sumo/coordenacao-missionaria` | [`app/(app)/estaca/sumo/coordenacao-missionaria/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/sumo/coordenacao-missionaria/page.tsx) | 971 | Client | stake-mission-coordination | ✅ Concluído |
| `/estaca/sumo/escalas/nova` | [`app/(app)/estaca/sumo/escalas/nova/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/sumo/escalas/nova/page.tsx) | 12 | Client | stake-schedules | ✅ Concluído |
| `/estaca/sumo/escalas` | [`app/(app)/estaca/sumo/escalas/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/sumo/escalas/page.tsx) | 60 | Client | stake-schedules | ✅ Concluído |
| `/estaca/sumo/escalas/[id]/editar` | [`app/(app)/estaca/sumo/escalas/[id]/editar/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/sumo/escalas/[id]/editar/page.tsx) | 62 | Client | stake-schedules, stake-leadership | ✅ Concluído |
| `/estaca/sumo/escalas/[id]` | [`app/(app)/estaca/sumo/escalas/[id]/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/sumo/escalas/[id]/page.tsx) | 60 | Client | stake-schedules | ✅ Concluído |
| `/estaca/sumo/guia-atuacao/admin` | [`app/(app)/estaca/sumo/guia-atuacao/admin/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/sumo/guia-atuacao/admin/page.tsx) | 28 | Server | stake-sumo-guide | ✅ Concluído |
| `/estaca/sumo/guia-atuacao/admin/[id]` | [`app/(app)/estaca/sumo/guia-atuacao/admin/[id]/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/sumo/guia-atuacao/admin/[id]/page.tsx) | 25 | Server | stake-sumo-guide | ✅ Concluído |
| `/estaca/sumo/guia-atuacao` | [`app/(app)/estaca/sumo/guia-atuacao/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/sumo/guia-atuacao/page.tsx) | 86 | Client | stake-sumo-guide | ✅ Concluído |
| `/estaca/sumo/indicadores-responsabilidades` | [`app/(app)/estaca/sumo/indicadores-responsabilidades/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/sumo/indicadores-responsabilidades/page.tsx) | 11 | Server | LocalStorage direto | ✅ Concluído |
| `/estaca/sumo/lideranca` | [`app/(app)/estaca/sumo/lideranca/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/sumo/lideranca/page.tsx) | 1031 | Client | stake-leadership, stake-organizations, stake-callings, stake-assignments | ✅ Concluído |
| `/estaca/sumo/mapa-responsabilidades` | [`app/(app)/estaca/sumo/mapa-responsabilidades/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/sumo/mapa-responsabilidades/page.tsx) | 11 | Server | LocalStorage direto | ✅ Concluído |
| `/estaca/sumo/membros` | [`app/(app)/estaca/sumo/membros/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/sumo/membros/page.tsx) | 138 | Client | stake-sumo-profiles, stake-leadership | ✅ Concluído |
| `/estaca/sumo/membros/[id]/editar` | [`app/(app)/estaca/sumo/membros/[id]/editar/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/sumo/membros/[id]/editar/page.tsx) | 108 | Client | stake-sumo-profiles, stake-leadership | ✅ Concluído |
| `/estaca/sumo/membros/[id]` | [`app/(app)/estaca/sumo/membros/[id]/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/sumo/membros/[id]/page.tsx) | 79 | Client | stake-sumo-profiles | ✅ Concluído |
| `/estaca/sumo/mordomias` | [`app/(app)/estaca/sumo/mordomias/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/sumo/mordomias/page.tsx) | 337 | Client | stake-assignments | ✅ Concluído |
| `/estaca/sumo` | [`app/(app)/estaca/sumo/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/sumo/page.tsx) | 698 | Client | stake-sumo-home, stake-council | ⚠️ Parcial ("Em breve") |
| `/estaca/sumo/responsabilidades/[id]` | [`app/(app)/estaca/sumo/responsabilidades/[id]/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/sumo/responsabilidades/[id]/page.tsx) | 32 | Server | LocalStorage direto | ✅ Concluído |
| `/estaca/sumo/reunioes` | [`app/(app)/estaca/sumo/reunioes/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/sumo/reunioes/page.tsx) | 477 | Client | stake-council | ✅ Concluído |
| `/estaca/unidades` | [`app/(app)/estaca/unidades/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/(app)/estaca/unidades/page.tsx) | 6 | Server | LocalStorage direto | ✅ Concluído |

---

## 4. Inventário de Autenticação e Rotas Gerais (4 Páginas)

| Rota | Arquivo Fonte | Linhas | Tipo | Serviços Conectados | Estado / Observações |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `/convite/[token]` | [`app/convite/[token]/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/convite/[token]/page.tsx) | 446 | Client | account-management | ✅ Concluído |
| `/login` | [`app/login/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/login/page.tsx) | 468 | Client | account-management, access-switching | ✅ Concluído |
| `/` | [`app/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/page.tsx) | 28 | Client | Auth sim / storage | ✅ Concluído |
| `/redefinir-senha/[token]` | [`app/redefinir-senha/[token]/page.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/app/redefinir-senha/[token]/page.tsx) | 393 | Client | account-management | ✅ Concluído |

---

## 5. Inventário dos Serviços de Domínio (`lib/services/`) (30 Serviços)

Os serviços encapsulam a lógica de negócio, operações de persistência e validações.

| Serviço | Arquivo | Linhas | Métodos / Funções Exportadas |
| :--- | :--- | :---: | :--- |
| `access-switching` | [`lib/services/access-switching.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/access-switching.ts) | 313 | isPresidencyCalling, isHighCouncilCalling, setMemoryStakeUser, getStoredStakeUser, getUserAccessSwitchInfo, switchActiveUnit (+1) |
| `account-management` | [`lib/services/account-management.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/account-management.ts) | 893 | sanitizeUsernamePart, generateSuggestedUsername, isValidUsernameFormat, isUsernameAvailable, isMemberAccountActive, listAssignedResponsibilities (+20) |
| `attendance-filter` | [`lib/services/attendance-filter.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/attendance-filter.ts) | 61 | getMembersWithAttendanceRecords, hasMemberAnyAttendanceRecord |
| `callings` | [`lib/services/callings.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/callings.ts) | 970 | OFFICIAL_CALLING_TEMPLATES, ORGANIZATION_ICONS, getOrganizationIcon, formatCallingTextForUnit, adjustCallingTitleGender, seedDefaultCallingsForUnit (+9) |
| `dashboard` | [`lib/services/dashboard.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/dashboard.ts) | 104 | DashboardService |
| `families` | [`lib/services/families.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/families.ts) | 337 | validateFamilySurname, getFamilyDisplayName, compareFamilyMembers, sortFamilyMembers, formatFamilyRoleLabel, getFamilyMemberCandidates (+2) |
| `groups` | [`lib/services/groups.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/groups.ts) | 313 | createOrReactivateUnitGroup, normalizeGroupId, getLinkedGroup, getGroupsForUnit, getActiveGroupsForUnit, hasActiveGroups (+9) |
| `retention` | [`lib/services/retention.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/retention.ts) | 173 | calculateRetentionAlerts |
| `retroactive-attendance` | [`lib/services/retroactive-attendance.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/retroactive-attendance.ts) | 180 | getPendingSundaysForUnit, createRetroactiveLink, listRetroactivePermissions |
| `sacramental-minutes` | [`lib/services/sacramental-minutes.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/sacramental-minutes.ts) | 140 | SacramentalMinutesService, WelcomeMemberTemplatesService |
| `stake-assignments` | [`lib/services/stake-assignments.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/stake-assignments.ts) | 394 | getStakeAssignment, requireStakeAssignment, createStakeAssignment, updateStakeAssignment, completeStakeAssignment, listStakeAssignments (+1) |
| `stake-callings` | [`lib/services/stake-callings.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/stake-callings.ts) | 332 | requireMemberForStake, getStakeCalling, requireStakeCalling, createStakeCalling, updateStakeCalling, releaseStakeCalling (+2) |
| `stake-conferences` | [`lib/services/stake-conferences.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/stake-conferences.ts) | 446 | getStakeConferenceOverview, createStakeConference, updateStakeConference, createStakeConferenceSession, updateStakeConferenceSession, getStakeConferenceDetail (+31) |
| `stake-council-responsibilities` | [`lib/services/stake-council-responsibilities.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/stake-council-responsibilities.ts) | 105 | getCouncilMemberResponsibilities, getCouncilStewardshipCatalogs, canEditCouncilResponsibilities, updateCouncilMemberResponsibility, getCouncilResponsibilityLinks |
| `stake-council` | [`lib/services/stake-council.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/stake-council.ts) | 537 | getStakeCouncilMeeting, requireStakeCouncilMeeting, createStakeCouncilMeeting, updateStakeCouncilMeeting, completeStakeCouncilMeeting, cancelStakeCouncilMeeting (+9) |
| `stake-gestao-overview` | [`lib/services/stake-gestao-overview.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/stake-gestao-overview.ts) | 284 | getStakeGestaoOverview |
| `stake-home` | [`lib/services/stake-home.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/stake-home.ts) | 943 | UNIT_FUTURE_ACTIONS_PREPARATION, formatSundayDateDisplay, resolveTargetSunday, evaluateUnitSessionLaunchStatus, calculateStakeTotalParticipationForDate, getStakeHomeSummary (+2) |
| `stake-leadership` | [`lib/services/stake-leadership.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/stake-leadership.ts) | 354 | getStakeLeadershipSummary, formatLeadershipDateDisplay, getStakeEligibleMembers, getStakeUnitsList, getStakeSpeakerOptions |
| `stake-management` | [`lib/services/stake-management.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/stake-management.ts) | 700 | listManagedUnits, getManagedUnitDetails, createUnitFromAdministrativeForm, updateUnitFromAdministrativeForm, requireUnitForStake, listStakeUnits (+16) |
| `stake-mission-coordination` | [`lib/services/stake-mission-coordination.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/stake-mission-coordination.ts) | 715 | MONTH_NAMES, getMonthName, getWeekDateRanges, formatWeekdayDate, getSundayForWeek, getMissionaryHomeSummary (+17) |
| `stake-organizations` | [`lib/services/stake-organizations.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/stake-organizations.ts) | 255 | requireActiveStake, listStakeOrganizations, getStakeOrganization, requireStakeOrganization, createStakeOrganization, updateStakeOrganization (+2) |
| `stake-schedules` | [`lib/services/stake-schedules.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/stake-schedules.ts) | 138 | getFourthSundays, getStakeSpeakingScheduleOverview, createStakeSpeakingProgram, updateStakeSpeakingProgram, publishStakeSpeakingProgram, completeStakeSpeakingProgram (+7) |
| `stake-scope` | [`lib/services/stake-scope.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/stake-scope.ts) | 26 | resolveStakeScope |
| `stake-summary` | [`lib/services/stake-summary.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/stake-summary.ts) | 81 | getStakeDashboardMetrics, formatMeetingDateDisplay |
| `stake-sumo-guide` | [`lib/services/stake-sumo-guide.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/stake-sumo-guide.ts) | 327 | SUMO_GUIDE_TOPICS, getGuideTopics, getGuideTopicsForResponsibilities |
| `stake-sumo-home` | [`lib/services/stake-sumo-home.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/stake-sumo-home.ts) | 399 | getCouncilMeetingStatusLabel, formatRelativeDays, getStakeSumoHomeOverview, buildCouncilMeetingInviteMessage |
| `stake-sumo-profiles` | [`lib/services/stake-sumo-profiles.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/stake-sumo-profiles.ts) | 43 | getStakeSumoProfiles, saveStakeSumoProfile, SUMO_RESPONSIBILITY_OPTIONS, SUMO_MORDOMIA_OPTIONS, SUMO_ORGANIZATION_OPTIONS |
| `stakes` | [`lib/services/stakes.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/stakes.ts) | 32 | CONTAGEM_STAKE_ID, createContagemStake, migrateLegacyUnitsToContagem |
| `unit-history` | [`lib/services/unit-history.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/unit-history.ts) | 256 | normalizeDateOnly, getMemberUnitHistory, getMemberUnitAtDate, getMembersForUnitAtDate, recordMemberUnitTransfer, getMemberUnitPeriodsSummary (+1) |
| `unit-reorganization` | [`lib/services/unit-reorganization.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/unit-reorganization.ts) | 511 | detectReorganizationFamilyIssues, getMissingFamilyMemberIds, detectReorganizationAccountIssues, saveReorganizationDraft, discardReorganizationDraft, executeUnitReorganization |

---

## 6. Distribuição dos Componentes React por Pasta (`components/`)

| Pasta / Domínio | Quantidade | Descrição / Responsabilidade |
| :--- | :---: | :--- |
| `components/attendance` | **8** | Componentes modulares de UI (AttendanceDialogs, AttendanceMemberList, AttendanceMemberRow, AttendanceSummary...) |
| `components` | **4** | Componentes modulares de UI (auth-provider, BrandIcon, MemberAttendanceEvolutionCard, MemberProfileSheet) |
| `components/design-system/buttons` | **6** | Componentes modulares de UI (ContactActionButton, IconButton, index, PrimaryButton...) |
| `components/design-system/cards` | **5** | Componentes modulares de UI (Card, index, InsightCard, MetricCard...) |
| `components/design-system/chips` | **5** | Componentes modulares de UI (ActiveFilterTag, CategoryChip, FilterChip, index...) |
| `components/design-system` | **8** | Componentes modulares de UI (ConfirmDialog, EmptyState, ErrorState, index...) |
| `components/design-system/forms` | **8** | Componentes modulares de UI (Checkbox, DateInput, FormActionBar, index...) |
| `components/design-system/icons` | **5** | Componentes modulares de UI (index, MaterialSymbol, UnitIcon, WardIcon...) |
| `components/design-system/insights` | **2** | Componentes modulares de UI (CareInsight, index) |
| `components/design-system/lists` | **4** | Componentes modulares de UI (index, ListSection, MemberListItem, SelectableListItem) |
| `components/design-system/modals` | **2** | Componentes modulares de UI (AppDialog, index) |
| `components/design-system/navigation` | **3** | Componentes modulares de UI (index, PageHeader, SectionHeader) |
| `components/design-system/sheets` | **2** | Componentes modulares de UI (AppBottomSheet, index) |
| `components/layout` | **4** | Componentes modulares de UI (bottom-nav, layout-context, navigation-items, top-bar) |
| `components/members` | **8** | Componentes modulares de UI (CallingEditSheet, FamilyCard, FamilyEditSheet, MemberAttendanceIntegrationCard...) |
| `components/stake/conferences` | **19** | Componentes modulares de UI (stake-conference-attendance-management-panel, stake-conference-attendance-summary-card, stake-conference-card, stake-conference-consolidated-view...) |
| `components/stake/council` | **70** | Componentes modulares de UI (council-access-profile-card, council-audit-history-architecture-card, council-auth-permission-architecture-card, council-backend-database-strategy-card...) |
| `components/stake/frequency-monitor` | **24** | Componentes modulares de UI (frequency-business-rules-card, frequency-change-point-analysis-card, frequency-code-change-execution-card, frequency-cycle-closure-card...) |
| `components/stake` | **1** | Componentes modulares de UI (index) |
| `components/stake/management` | **18** | Componentes modulares de UI (critical-area-dialog, fourth-sunday-card, gestao-create-unit-action, gestao-header...) |
| `components/stake/sumo` | **18** | Componentes modulares de UI (sumo-dashboard-card, sumo-guide-profile-card, sumo-guide-summary-card, sumo-guide-topic-card...) |
| `components/ui` | **1** | Componentes modulares de UI (index) |
| `components/unit` | **5** | Componentes modulares de UI (AtaLaunchDialog, calling-autocomplete, hymn-selector, member-autocomplete...) |

---

## 7. Inventário dos Testes Automatizados (`lib/**/__tests__/`)

| Arquivo de Teste | Qtd. Testes Declarados | Suítes | Foco de Validação |
| :--- | :---: | :---: | :--- |
| [`lib/analytics/__tests__/consolidated-attendance.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/analytics/__tests__/consolidated-attendance.test.ts) | 21 | 2 | Teste unitário e de integração lógica |
| [`lib/analytics/__tests__/dados-consolidated.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/analytics/__tests__/dados-consolidated.test.ts) | 5 | 1 | Teste unitário e de integração lógica |
| [`lib/analytics/__tests__/dados-novos-cards.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/analytics/__tests__/dados-novos-cards.test.ts) | 7 | 2 | Teste unitário e de integração lógica |
| [`lib/analytics/__tests__/dados-retention-card.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/analytics/__tests__/dados-retention-card.test.ts) | 4 | 1 | Teste unitário e de integração lógica |
| [`lib/analytics/__tests__/member-unit-attendance.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/analytics/__tests__/member-unit-attendance.test.ts) | 6 | 1 | Teste unitário e de integração lógica |
| [`lib/analytics/__tests__/new-member-retention.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/analytics/__tests__/new-member-retention.test.ts) | 8 | 1 | Teste unitário e de integração lógica |
| [`lib/analytics/__tests__/observed-returns.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/analytics/__tests__/observed-returns.test.ts) | 7 | 0 | Teste unitário e de integração lógica |
| [`lib/analytics/__tests__/retention-summary.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/analytics/__tests__/retention-summary.test.ts) | 1 | 1 | Teste unitário e de integração lógica |
| [`lib/analytics/__tests__/sacramental-indicators.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/analytics/__tests__/sacramental-indicators.test.ts) | 2 | 0 | Teste unitário e de integração lógica |
| [`lib/export/__tests__/attendance-report-data.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/export/__tests__/attendance-report-data.test.ts) | 11 | 1 | Teste unitário e de integração lógica |
| [`lib/export/__tests__/classification.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/export/__tests__/classification.test.ts) | 4 | 1 | Teste unitário e de integração lógica |
| [`lib/export/__tests__/consolidated-unit-report.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/export/__tests__/consolidated-unit-report.test.ts) | 1 | 1 | Teste unitário e de integração lógica |
| [`lib/export/__tests__/executive-report-data.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/export/__tests__/executive-report-data.test.ts) | 13 | 1 | Teste unitário e de integração lógica |
| [`lib/export/__tests__/export-integrity.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/export/__tests__/export-integrity.test.ts) | 6 | 0 | Teste unitário e de integração lógica |
| [`lib/export/__tests__/history-integrity.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/export/__tests__/history-integrity.test.ts) | 2 | 1 | Teste unitário e de integração lógica |
| [`lib/export/__tests__/reorganization-excel.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/export/__tests__/reorganization-excel.test.ts) | 1 | 1 | Teste unitário e de integração lógica |
| [`lib/export/__tests__/unit-report-retention.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/export/__tests__/unit-report-retention.test.ts) | 5 | 1 | Teste unitário e de integração lógica |
| [`lib/services/__tests__/absence-confirmation.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/__tests__/absence-confirmation.test.ts) | 1 | 1 | Teste unitário e de integração lógica |
| [`lib/services/__tests__/access-switching.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/__tests__/access-switching.test.ts) | 6 | 1 | Teste unitário e de integração lógica |
| [`lib/services/__tests__/account-management.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/__tests__/account-management.test.ts) | 10 | 0 | Teste unitário e de integração lógica |
| [`lib/services/__tests__/architecture-preparation.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/__tests__/architecture-preparation.test.ts) | 11 | 1 | Teste unitário e de integração lógica |
| [`lib/services/__tests__/callings.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/__tests__/callings.test.ts) | 7 | 1 | Teste unitário e de integração lógica |
| [`lib/services/__tests__/dashboard.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/__tests__/dashboard.test.ts) | 3 | 1 | Teste unitário e de integração lógica |
| [`lib/services/__tests__/data-integrity.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/__tests__/data-integrity.test.ts) | 3 | 1 | Teste unitário e de integração lógica |
| [`lib/services/__tests__/families.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/__tests__/families.test.ts) | 16 | 6 | Teste unitário e de integração lógica |
| [`lib/services/__tests__/frequency-flow.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/__tests__/frequency-flow.test.ts) | 13 | 1 | Teste unitário e de integração lógica |
| [`lib/services/__tests__/frequency-history.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/__tests__/frequency-history.test.ts) | 7 | 1 | Teste unitário e de integração lógica |
| [`lib/services/__tests__/group-corrections.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/__tests__/group-corrections.test.ts) | 14 | 1 | Teste unitário e de integração lógica |
| [`lib/services/__tests__/groups.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/__tests__/groups.test.ts) | 12 | 1 | Teste unitário e de integração lógica |
| [`lib/services/__tests__/integration.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/__tests__/integration.test.ts) | 2 | 1 | Teste unitário e de integração lógica |
| [`lib/services/__tests__/linked-group-lifecycle.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/__tests__/linked-group-lifecycle.test.ts) | 7 | 5 | Teste unitário e de integração lógica |
| [`lib/services/__tests__/member-status.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/__tests__/member-status.test.ts) | 8 | 1 | Teste unitário e de integração lógica |
| [`lib/services/__tests__/retention.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/__tests__/retention.test.ts) | 7 | 1 | Teste unitário e de integração lógica |
| [`lib/services/__tests__/retroactive-attendance.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/__tests__/retroactive-attendance.test.ts) | 12 | 1 | Teste unitário e de integração lógica |
| [`lib/services/__tests__/stake-administration-shell.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/__tests__/stake-administration-shell.test.ts) | 5 | 1 | Teste unitário e de integração lógica |
| [`lib/services/__tests__/stake-council-meetings-ui.test.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/__tests__/stake-council-meetings-ui.test.tsx) | 16 | 1 | Teste unitário e de integração lógica |
| [`lib/services/__tests__/stake-home-ui.test.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/__tests__/stake-home-ui.test.tsx) | 3 | 1 | Teste unitário e de integração lógica |
| [`lib/services/__tests__/stake-home.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/__tests__/stake-home.test.ts) | 29 | 3 | Teste unitário e de integração lógica |
| [`lib/services/__tests__/stake-leadership.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/__tests__/stake-leadership.test.ts) | 6 | 1 | Teste unitário e de integração lógica |
| [`lib/services/__tests__/stake-linked-groups-flow.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/__tests__/stake-linked-groups-flow.test.ts) | 9 | 1 | Teste unitário e de integração lógica |
| [`lib/services/__tests__/stake-management-ui.test.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/__tests__/stake-management-ui.test.tsx) | 16 | 1 | Teste unitário e de integração lógica |
| [`lib/services/__tests__/stake-management.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/__tests__/stake-management.test.ts) | 57 | 2 | Teste unitário e de integração lógica |
| [`lib/services/__tests__/stake-mission-coordination.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/__tests__/stake-mission-coordination.test.ts) | 9 | 1 | Teste unitário e de integração lógica |
| [`lib/services/__tests__/stake-stewardships-ui.test.tsx`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/__tests__/stake-stewardships-ui.test.tsx) | 15 | 1 | Teste unitário e de integração lógica |
| [`lib/services/__tests__/stake-summary.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/__tests__/stake-summary.test.ts) | 6 | 1 | Teste unitário e de integração lógica |
| [`lib/services/__tests__/stake-sumo-home.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/__tests__/stake-sumo-home.test.ts) | 11 | 1 | Teste unitário e de integração lógica |
| [`lib/services/__tests__/stake-sumo.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/__tests__/stake-sumo.test.ts) | 29 | 8 | Teste unitário e de integração lógica |
| [`lib/services/__tests__/stakes.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/__tests__/stakes.test.ts) | 18 | 1 | Teste unitário e de integração lógica |
| [`lib/services/__tests__/unit-history.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/__tests__/unit-history.test.ts) | 13 | 1 | Teste unitário e de integração lógica |
| [`lib/services/__tests__/unit-profile-improvements.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/__tests__/unit-profile-improvements.test.ts) | 6 | 0 | Teste unitário e de integração lógica |
| [`lib/services/__tests__/unit-profile-sync.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/__tests__/unit-profile-sync.test.ts) | 4 | 1 | Teste unitário e de integração lógica |
| [`lib/services/__tests__/unit-reorganization-ui-logic.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/__tests__/unit-reorganization-ui-logic.test.ts) | 7 | 1 | Teste unitário e de integração lógica |
| [`lib/services/__tests__/unit-reorganization.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/__tests__/unit-reorganization.test.ts) | 16 | 1 | Teste unitário e de integração lógica |
| [`lib/services/__tests__/visitor-frequency-flow.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/services/__tests__/visitor-frequency-flow.test.ts) | 2 | 1 | Teste unitário e de integração lógica |
| [`lib/utils/__tests__/id.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/utils/__tests__/id.test.ts) | 7 | 1 | Teste unitário e de integração lógica |
| [`lib/utils/__tests__/member-search.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/utils/__tests__/member-search.test.ts) | 15 | 2 | Teste unitário e de integração lógica |
| [`lib/utils/__tests__/membros-correcoes.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/utils/__tests__/membros-correcoes.test.ts) | 28 | 8 | Teste unitário e de integração lógica |
| [`lib/utils/__tests__/phone.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/utils/__tests__/phone.test.ts) | 15 | 4 | Teste unitário e de integração lógica |
| [`lib/utils/__tests__/resolve-org.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/utils/__tests__/resolve-org.test.ts) | 15 | 0 | Teste unitário e de integração lógica |
| [`lib/utils/__tests__/string.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/utils/__tests__/string.test.ts) | 1 | 1 | Teste unitário e de integração lógica |
| [`lib/utils/__tests__/unit-labels.test.ts`](file:///C:/Users/Isabella/Desktop/Contagem PLUS BACKUP/contagem+/lib/utils/__tests__/unit-labels.test.ts) | 3 | 1 | Teste unitário e de integração lógica |
