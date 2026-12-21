# Matriz de Impacto entre Especificações (`Spec Impact Matrix`) — Contagem+ 🟢 CONFIRMADO

- **Versão de referência:** commit `5e18644`
- **Propósito:** Mapear dependências diretas e risco de regressão entre os 13 módulos para orientar refatoração (`01.04`) e migração (`02.x`).

| Módulo Origem | Depende diretamente de | Módulos impactados se alterado | Fronteira de persistência | Risco de regressão |
|---|---|---|---|---|
| `persistencia-e-servicos` | — | **Todos os módulos** (exceto cálculo puro em `indicadores-e-dados`) | `contagem_plus_data_v3` (`_version` OCC) | **Crítico** |
| `auth-e-acesso` | `persistencia-e-servicos`, `gestao-unidades-e-contas` | `coordenacao-missionaria`, `conferencias-e-formularios-publicos`, `sumo-conselho-e-conselho-estaca`, shell `(app)` | `auth_user`, `contagem_stake_user`, cookie `cf_admin_session` | **Crítico** |
| `membros-familias-e-chamados` | `persistencia-e-servicos` | `frequencia-visitantes-e-rascunhos`, `indicadores-e-dados`, `exportacoes-pdf-excel`, `coordenacao-missionaria`, `gestao-unidades-e-contas`, `atas-sacramentais` | `DbData` (`members`, `families`, `groups`, `unitCallings`, `unitProfiles`) | **Crítico** |
| `frequencia-visitantes-e-rascunhos` | `persistencia-e-servicos`, `membros-familias-e-chamados` | `indicadores-e-dados`, `exportacoes-pdf-excel`, `notificacoes-e-pwa`, `gestao-unidades-e-contas` (`stake-home`) | `DbData` (`sessions`, `records`, `retroactivePermissions`) | **Alto** |
| `indicadores-e-dados` | `persistencia-e-servicos`, `frequencia-visitantes-e-rascunhos`, `membros-familias-e-chamados` | `exportacoes-pdf-excel`, `gestao-unidades-e-contas` (`stake-home`, `stake-summary`) | Funções puras (lê `StakeIndicatorSettings`) | **Alto** |
| `exportacoes-pdf-excel` | `indicadores-e-dados`, `atas-sacramentais`, `conferencias-e-formularios-publicos` | Telas de `unidade/dados`, `estaca/dados`, `unidade/atas`, `conferencias`, `reorganizacoes` | Somente leitura + download client-side | **Médio** |
| `atas-sacramentais` | `membros-familias-e-chamados`, `exportacoes-pdf-excel` | `indicadores-e-dados` (`sacramental-indicators`), `exportacoes-pdf-excel` | Chaves isoladas `contagem_atas_sacramentais` e `contagem_welcome_templates` | **Médio** |
| `coordenacao-missionaria` | `persistencia-e-servicos`, `membros-familias-e-chamados`, `auth-e-acesso` | `gestao-unidades-e-contas` (escopo restrito), `sumo-conselho-e-conselho-estaca` | `DbData` (`missionaryCoordination*`, `Member.covenantProgress`) + guias locais | **Alto** |
| `conferencias-e-formularios-publicos` | `persistencia-e-servicos`, `auth-e-acesso` | `notificacoes-e-pwa` (`getSundayConferenceException`), `exportacoes-pdf-excel` | `DbData` + `.data/conference-forms.json` + `.data/uploads/` + `.data/.session-secret` | **Alto** |
| `sumo-conselho-e-conselho-estaca` | `persistencia-e-servicos`, `membros-familias-e-chamados` | `auth-e-acesso` (mordomias/permissões), `coordenacao-missionaria` | `DbData` + overrides locais (`STEWARDSHIP_HANDBOOK_OVERRIDE_PREFIX`, `GUIDE_OVERRIDE_PREFIX`) | **Médio** |
| `gestao-unidades-e-contas` | `persistencia-e-servicos`, `membros-familias-e-chamados`, `auth-e-acesso` | `auth-e-acesso`, `membros-familias-e-chamados`, `frequencia-visitantes-e-rascunhos` | `DbData` + `contagem_plus_reorg_lock` | **Crítico** |
| `notificacoes-e-pwa` | `persistencia-e-servicos`, `conferencias-e-formularios-publicos` | `app/layout.tsx`, `UnitNotificationsRunner`, `StakeSundayCompletionNotifier` | Preferências em `LocalStorage` + `.data/push-subscriptions.json` + SW Cache | **Médio** |
| `design-system-e-layout` | — | Todas as rotas em `app/(app)/*` e `app/confirmar-presenca/*` | Sem persistência | **Médio** |
