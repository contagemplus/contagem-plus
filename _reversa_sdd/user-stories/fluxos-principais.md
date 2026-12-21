# Histórias de Usuário dos Fluxos Principais (`user-stories/fluxos-principais.md`)

> Especificação comportamental consolidada a partir do código-fonte (commit `5e18644`) usando exclusivamente personas e dados sintéticos.

---

## Personas Identificadas 🟢 CONFIRMADO

1. **Líder da Unidade (`unidade`, escopo `full`):** secretário ou líder local que lança frequência dominical, registra visitantes, lavra atas sacramentais, gerencia membros/famílias/chamados e analisa dados da unidade.
2. **Líder de Coordenação Missionária Restrito (`unidade`, escopo `missionary_coordination`):** líder local com acesso focado exclusivamente em `/unidade/membros/missao*` para conduzir reuniões guiadas e ações missionárias.
3. **Líder da Estaca (Presidência / Secretário, `estaca` geral):** administra unidades, grupos vinculados, contas/convites, reorganizações atômicas, liberações retroativas, conferências, formulários públicos e indicadores globais.
4. **Sumo Conselheiro (`estaca` restrito):** acompanha responsabilidades (`VA`, `RT`, `MORDOMIA`, `ORGANIZACAO`), auditorias, escalas de discursantes, conselho da estaca e coordenação missionária mensal.
5. **Visitante Público de Conferência (não autenticado):** acessa `/confirmar-presenca/[token]` para confirmar sua presença e a de sua família nas sessões da conferência.

---

## US-01 — Autenticação e Alternância de Contexto Estaca ↔ Unidade
- **Unit relacionada:** `_reversa_sdd/auth-e-acesso/` e `login-e-alternancia-contexto/` 🟢
- **História:** Como **Líder da Estaca**, quero entrar com minhas credenciais e visitar temporariamente uma unidade específica mantendo retorno direto à Estaca, para apoiar o acompanhamento local sem perder meu contexto original.
- **Critérios de Aceite:**
  - Contas com `status === 'inactive'` são impedidas de permanecer autenticadas no `AuthProvider`.
  - Visitar uma unidade grava `contagem_stake_user` e direciona para `/unidade/dashboard`; retornar restaura a sessão original da Estaca.
  - Usuários com `unitAccessScope === 'missionary_coordination'` acessam somente `/unidade/membros/missao*`.

## US-02 — Lançamento de Frequência Dominical, Visitantes e Grupos Vinculados
- **Unit relacionada:** `_reversa_sdd/frequencia-visitantes-e-rascunhos/` e sub-units 🟢
- **História:** Como **Líder da Unidade**, quero lançar a chamada sacramental aos domingos (para a reunião principal e eventuais grupos vinculados), registrar visitantes anônimos ou identificados e justificar quando não houver reunião, para manter o histórico fiel da unidade.
- **Critérios de Aceite:**
  - `evaluateNewFrequencyFlow` orienta seleção entre reunião principal e grupos vinculados e sinaliza reunião conjunta no 1º domingo do mês.
  - `validateSave` bloqueia datas não-domingo, impede duplicidade `(unitId, sessionDate, groupId)` e alerta sobre domingos pendentes intermediários sem sugerir domingos futuros.
  - Sessões `no_meeting` justificadas não entram nas médias de frequência.

## US-03 — Liberação de Frequência Retroativa pela Estaca
- **Unit relacionada:** `_reversa_sdd/frequencia-visitantes-e-rascunhos/visitantes-e-frequencia-retroativa/` 🟢
- **História:** Como **Líder da Estaca**, quero visualizar domingos pendentes das últimas 26 semanas de uma unidade e gerar um link retroativo compartilhável por WhatsApp, para regularizar lacunas sem liberar alterações livres no passado.
- **Critérios de Aceite:**
  - `getPendingSundaysForUnit` exclui domingos já marcados como `completed` ou `no_meeting`.
  - `createRetroactiveLink` rejeita datas que não sejam domingo e grava `RetroactivePermission` com `status = 'active'`.

## US-04 — Gestão de Membros, Famílias, Chamados e Histórico Temporal
- **Unit relacionada:** `_reversa_sdd/membros-familias-e-chamados/` e `gestao-membros-familias-e-historico/` 🟢
- **História:** Como **Líder da Unidade**, quero cadastrar membros, organizá-los em famílias e grupos vinculados, atualizar chamados sincronizados com a liderança e preservar seu histórico temporal em transferências, para que relatórios passados nunca distorçam a história.
- **Critérios de Aceite:**
  - Grupos vinculados utilizam exclusivamente o rol da unidade responsável sem cadastro duplicado de membros.
  - Consultas em datas passadas via `getMembersForUnitAtDate` respeitam `Member.unitHistory`.
  - Mudanças em `UnitCalling` mantêm sincronização bidirecional com `UnitProfile.leadership`.

## US-05 — Lavratura de Atas Sacramentais e Templates de Boas-Vindas
- **Unit relacionada:** `_reversa_sdd/atas-sacramentais/` e `lavratura-ata-e-boas-vindas/` 🟢
- **História:** Como **Líder da Unidade**, quero registrar atas sacramentais estruturadas em 6 abas (com hinos oficiais e textos automáticos de boas-vindas para mudanças e novos conversos) e exportá-las em PDF, para manter registro organizado da reunião sacramental.
- **Critérios de Aceite:**
  - Registros são filtrados por `unitId` e escopo (`groupId` vs reunião principal) ordenados por data decrescente.
  - Templates padrão diferenciam boas-vindas de transferência/mudança e de novo membro/converso.

## US-06 — Análise de Indicadores, Retenção e Insights
- **Unit relacionada:** `_reversa_sdd/indicadores-e-dados/` e `calculo-indicadores-e-retencao/` 🟢
- **História:** Como **Líder da Unidade ou da Estaca**, quero acompanhar médias consolidadas sem dupla contagem entre alas e grupos, retenção por coortes de novos membros e insights automáticos com base na janela configurada da Estaca, para apoiar o acompanhamento de liderança.
- **Critérios de Aceite:**
  - `calculateConsolidatedAttendanceForDate` deduplica presença nominal no mesmo domingo entre unidade principal e grupos.
  - `activityMeetingsWindow` respeita configuração da Estaca (padrão `12` reuniões sacramentais).

## US-07 — Exportação de Relatórios em PDF e Planilhas Excel
- **Unit relacionada:** `_reversa_sdd/exportacoes-pdf-excel/` e `geracao-relatorios-pdf-excel/` 🟢
- **História:** Como **Líder da Unidade ou da Estaca**, quero gerar relatórios PDF e planilhas `.xlsx` fiéis aos indicadores exibidos na tela (Unidade, Executivo, Estaca, Atas, Listas de Frequência, Conferências e Reorganização), para compartilhar nas reuniões de liderança.
- **Critérios de Aceite:**
  - Preparadores puros em `lib/export/reports/*` reutilizam `lib/analytics/*` garantindo paridade numérica exata.

## US-08 — Reunião Guiada de Coordenação Missionária e Rascunhos
- **Unit relacionada:** `_reversa_sdd/coordenacao-missionaria/` e `reuniao-guiada-e-rascunhos/` 🟢
- **História:** Como **Líder de Coordenação Missionária**, quero conduzir a reunião semanal guiada avaliando pessoas priorizadas, salvando rascunho privado quando necessário, travando marcos únicos concluídos do Caminho do Convênio e gerando ações e resumo para WhatsApp, para acompanhar amigos da Igreja e novos membros com consistência.
- **Critérios de Aceite:**
  - Rascunhos (`isDraft: true`) ficam ocultos a usuários não autorizados (`isMissionaryDraftVisibleToUser`).
  - Marcos únicos já concluídos não permitem regressão (`getOneTimeMilestoneLock`).
  - A Estaca acompanha a conclusão semanal (`week1..week6`) no painel mensal.

## US-09 — Conferências e Confirmação Pública de Presença por Token
- **Unit relacionada:** `_reversa_sdd/conferencias-e-formularios-publicos/` e `confirmacao-publica-por-token/` 🟢
- **História:** Como **Líder da Estaca** e **Visitante Público**, quero publicar um link `/confirmar-presenca/[token]` seguro (com upload de banner e pré-visualização OG) para que visitantes confirmem até 15 pessoas sem login e sem exposição de respostas de terceiros.
- **Critérios de Aceite:**
  - `GET /api/conference-forms/[token]` omite respostas e lista nominal completa (`toPublicConferenceForm`).
  - `POST` valida 1–15 pessoas, honeypot silencioso, expiração pós-conferência e rate limit por IP+token.

## US-10 — Conselho da Estaca, Sumo Conselho e Escalas de Discursantes
- **Unit relacionada:** `_reversa_sdd/sumo-conselho-e-conselho-estaca/` e `conselho-e-escalas-discursantes/` 🟢
- **História:** Como **Líder da Estaca ou Sumo Conselheiro**, quero organizar reuniões do Conselho da Estaca (com pautas, apoios e desobrigações), publicar escalas mensais de discursantes para os 4º domingos e consultar mordomias e guias de atuação, para coordenar as designações da Estaca.
- **Critérios de Aceite:**
  - `getFourthSundays` calcula corretamente os 4º domingos e progride escalas de `draft` até `published` / `completed`.

## US-11 — Gestão de Unidades, Contas, Convites e Reorganização Atômica
- **Unit relacionada:** `_reversa_sdd/gestao-unidades-e-contas/` e `reorganizacao-atomica-e-contas/` 🟢
- **História:** Como **Líder da Estaca**, quero criar unidades/grupos, graduar grupos para ramo, gerenciar contas com convites temporários e executar reorganizações de membros e famílias de forma atômica, para evitar divisões familiares ou transferências parciais.
- **Critérios de Aceite:**
  - `detectReorganizationAccountIssues` bloqueia execução quando há contas incompatíveis ativas; `executeUnitReorganization` usa lock + transação OCC.
  - Convites expiram em 2 horas e tokens de reset em 30 minutos.

## US-12 — Lembretes Locais, PWA Offline e Web Push
- **Unit relacionada:** `_reversa_sdd/notificacoes-e-pwa/` e `lembretes-e-web-push/` 🟢
- **História:** Como **Usuário do Contagem+ no celular**, quero instalar o PWA com suporte offline em produção, receber lembretes locais nos domingos sem conferência e optar por notificações Web Push quando VAPID estiver configurado, para não esquecer o lançamento dominical.
- **Critérios de Aceite:**
  - Service Worker `contagem-plus-v3` ignora `/_next/` e `/api/` e sanitiza rotas ao abrir notificações.
  - Ausência de chave VAPID degrada graciosamente para `awaiting_vapid`.

## US-13 — Design System MD3 Modo Claro e Shell Responsivo Mobile-First
- **Unit relacionada:** `_reversa_sdd/design-system-e-layout/` e `tema-md3-e-shell-responsivo/` 🟢
- **História:** Como **Usuário em dispositivos móveis (320px–430px) ou desktop**, quero utilizar uma interface acessível em modo claro WCAG 2.2 AA com tema automático Unidade/Estaca, bottom sheets seguros (fechamento exclusivo via X/`Escape`/`popstate`) e ajuste de teclado virtual, para operar rapidamente durante as reuniões.
- **Critérios de Aceite:**
  - `AppLayout` aplica `data-theme="estaca"` automaticamente em `/estaca*` e mantém container `max-w-5xl mx-auto` sem padding horizontal duplicado.
