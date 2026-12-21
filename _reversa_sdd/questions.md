# Perguntas para Validação — Contagem+

> Gerado pelo Revisor em 2026-12-16 (versão de referência: commit `5e18644` | `checkpoint-00.02-baseline`)
> Última atualização com respostas do stakeholder: 2026-12-16 (`8/8` respondidas — validação humana 100% concluída).

---

## Pergunta 1

**Contexto:** Módulo `frequencia-visitantes-e-rascunhos` — lançamento dominical em `app/(app)/unidade/frequencia/` e `components/attendance/` (comparado a coordenação missionária, reorganização e conferências que já possuem rascunhos formais).
**Spec afetada:** [`_reversa_sdd/frequencia-visitantes-e-rascunhos/requirements.md`], [`_reversa_sdd/frequencia-visitantes-e-rascunhos/lancamento-frequencia-dominical/design.md`]
**Pergunta:** A chamada dominical (`AttendanceSession`) deve permanecer sem autosave antes de clicar em salvar (mantendo apenas estado em memória durante o preenchimento), ou deve ganhar rascunho automático local/remoto para evitar perda de marcações caso a aba feche acidentalmente?
**Impacto:** Se o autosave for desejado, a spec de `lancamento-frequencia-dominical` precisa incluir chave/tabela de rascunho em andamento, recuperação ao reabrir e limpeza após consolidação; caso contrário, o comportamento atual sem autosave passa a ser 🟢 confirmado como regra de negócio.

✅ Respondida
**Resposta:** Deve ter autosave de rascunho na chamada dominical para evitar perda de marcações caso a aba feche acidentalmente (regra confirmada; implementação planejada para evolução futura).

---

## Pergunta 2

**Contexto:** Módulo `frequencia-visitantes-e-rascunhos` — `createRetroactiveLink` em `lib/services/retroactive-attendance.ts:101-178` e `markRetroactivePermissionUsed` em `lib/storage.ts:2257-2262`. O tipo `RetroactivePermission` (`lib/types.ts:1010`) declara `status: 'active' | 'used' | 'expired'`, mas não existe lógica automática de expiração no código atual.
**Spec afetada:** [`_reversa_sdd/frequencia-visitantes-e-rascunhos/design.md`], [`_reversa_sdd/frequencia-visitantes-e-rascunhos/visitantes-e-frequencia-retroativa/design.md`]
**Pergunta:** Um link de frequência retroativa (`ret_<timestamp>_<rand>`) deve expirar automaticamente após um prazo fixo (ex.: 24h, 48h ou 7 dias) ou após o próximo domingo, ou a expiração é apenas revogação manual / uso único (`'used'`)?
**Impacto:** Define o TTL obrigatório na validação do token em `app/(app)/unidade/frequencia/[id]/page.tsx` e nas políticas server-side da Fase `02`.

✅ Respondida
**Resposta:** O link deve expirar automaticamente após **48 horas** da criação e imediatamente após ser marcado como `used` (regra confirmada; implementação pendente para `01.03`/`02.04`).

---

## Pergunta 3

**Contexto:** Módulos `persistencia-e-servicos` e `atas-sacramentais` — `SacramentalMinutesService` (`lib/services/sacramental-minutes.ts:5,43-58`) grava `contagem_atas_sacramentais` e `contagem_welcome_templates` fora de `DbData` (`contagem_plus_data_v3`), sem OCC (`_version`) e sem disparar `contagem_storage_error`.
**Spec afetada:** [`_reversa_sdd/atas-sacramentais/requirements.md`], [`_reversa_sdd/atas-sacramentais/lavratura-ata-e-boas-vindas/design.md`], [`_reversa_sdd/persistencia-e-servicos/requirements.md`]
**Pergunta:** Na unificação de backup (`01.10`) e migração para Postgres (`02.03`/`02.05`), as atas sacramentais e os templates de boas-vindas devem ser integrados ao backup único do sistema e usar controle de concorrência otimista (`version`/lock) em edições simultâneas da mesma ata?
**Impacto:** Define se o escopo da etapa `01.10` inclui consolidação dessas chaves no export/restore de backup local e se a Fase `02.07` aplica bloqueio otimista na tabela de atas.

> **Nota em linguagem simples:** Hoje as Atas Sacramentais e os Modelos de Boas-vindas ficam guardados em uma "gaveta separada" do restante dos dados do aplicativo — por causa disso, um backup simples pode deixá-los de fora e duas edições simultâneas da mesma ata podem se sobrescrever sem aviso.

✅ Respondida
**Resposta:** Sim — integrar as atas sacramentais e os templates de boas-vindas ao backup único do sistema (`01.10`/`02.05`) e aplicar controle de concorrência otimista (`version`/lock) em edições simultâneas da mesma ata (`02.07`).

---

## Pergunta 4

**Contexto:** Módulo `auth-e-acesso` — `AuthProvider` (`components/auth-provider.tsx`), `lib/services/access-switching.ts:274-335` e `app/login/page.tsx` (`contagem_last_login_unit`).
**Spec afetada:** [`_reversa_sdd/auth-e-acesso/requirements.md`], [`_reversa_sdd/auth-e-acesso/tasks.md`], [`_reversa_sdd/auth-e-acesso/login-e-alternancia-contexto/design.md`]
**Pergunta:** Após a migração para Supabase Auth (`02.04`), qual política deve valer para: (a) expiração de sessão por inatividade vs tempo absoluto/refresh token, (b) manter reload completo na troca Estaca ↔ Unidade ou adotar troca reativa, e (c) manter ou remover a pré-seleção `contagem_last_login_unit` em dispositivos compartilhados?
**Impacto:** Define os requisitos não funcionais de sessão JWT, limpeza de cache entre contextos e privacidade em aparelhos compartilhados (`01.10` e `02.04`).

✅ Respondida
**Resposta:** Criar opção explícita (botão/caixa de seleção) na tela de login para o usuário escolher se deseja permanecer conectado ou não no dispositivo (controle de permanência em dispositivos compartilhados para `02.04`). A escolha técnica entre reload completo ou troca reativa na alternância Estaca ↔ Unidade fica registrada para avaliação técnica na Fase `02`.

---

## Pergunta 5

**Contexto:** Módulo `conferencias-e-formularios-publicos` — `GET /api/conference-forms/[token]/members` (`app/api/conference-forms/[token]/members/route.ts:45-59`, `lib/server/conference-forms-store.ts:145-164`). Já foi confirmado no código que a resposta retorna apenas `{ ref, fullName }` (exigindo unidade + mínimo 3 caracteres, máx. 6 resultados e rate limit `30/min`).
**Spec afetada:** [`_reversa_sdd/conferencias-e-formularios-publicos/requirements.md`], [`_reversa_sdd/conferencias-e-formularios-publicos/design.md`], [`_reversa_sdd/conferencias-e-formularios-publicos/confirmacao-publica-por-token/tasks.md`]
**Pergunta:** Mesmo com a projeção mínima `{ ref, fullName }`, o autocomplete público de nomes de membros deve permanecer habilitado por padrão em todos os formulários públicos de conferência, ou deve existir opção por formulário para desativá-lo (entrada 100% manual sem busca no diretório)?
**Impacto:** Define se o toggle de privacidade entra no modelo de `ConferenceConfirmationForm` antes/durante a auditoria `01.10` e `02.05`.

✅ Respondida
**Resposta:** Pode continuar habilitado por padrão com a projeção mínima `{ ref, fullName }` já existente.

---

## Pergunta 6

**Contexto:** Módulo `notificacoes-e-pwa` — `public/sw.js:151-166`, `lib/services/pwa-notifications.ts` e `app/api/notifications/push/subscribe/route.ts`. A assinatura Web Push e os lembretes locais existem, mas não há envio push disparado por servidor/cron no código atual.
**Spec afetada:** [`_reversa_sdd/notificacoes-e-pwa/requirements.md`], [`_reversa_sdd/notificacoes-e-pwa/lembretes-e-web-push/design.md`]
**Pergunta:** Os lembretes semanais via Web Push com o app fechado serão disparados por rotina agendada no servidor (cron/Edge Function na Fase `02`/`03`), ou o PWA deve manter apenas notificações locais disparadas enquanto o aplicativo está aberto?
**Impacto:** Define se a arquitetura de produção precisa provisionar job agendado server-side + tabela de assinaturas vinculada a `auth.uid()` com correção do `scope`/`userId` no evento `pushsubscriptionchange`.

✅ Respondida
**Resposta:** Deve funcionar com o aplicativo fechado (disparo server-side agendado via cron/Edge Function planejado para a Fase `02`/`03`, incluindo vínculo de `auth.uid()` e correção de `scope`/`userId` em `public/sw.js:163-164`).

---

## Pergunta 7

**Contexto:** Módulo `membros-familias-e-chamados` — `lib/services/unit-history.ts`, `lib/services/callings.ts` e `UnitProfile.leadership`.
**Spec afetada:** [`_reversa_sdd/membros-familias-e-chamados/design.md`]
**Pergunta:** Confirma duas regras para a modelagem relacional (`02.03`): (a) ao transferir um membro para fora da Estaca ou desativá-lo, seu histórico de `AttendanceRecord` deve ser preservado via arquivamento sem exclusão física? e (b) `UnitCalling` deve ser a única fonte de verdade para liderança, derivando `UnitProfile.leadership` em vez de manter duas fontes sincronizadas?
**Impacto:** Evita perda de séries históricas de frequência/indicadores e elimina risco de divergência entre chamados e perfil da unidade no Postgres.

✅ Respondida (delegada à recomendação técnica)
**Resposta:** Adotar a melhor opção recomendada para o projeto: (a) arquivar membro em saída externa preservando integralmente o histórico de `AttendanceRecord` sem exclusão física; (b) usar `UnitCalling` como única fonte de verdade para liderança, derivando `UnitProfile.leadership` na modelagem relacional `02.03`.

---

## Pergunta 8

**Contexto:** Módulo `coordenacao-missionaria` — `lib/services/missionary-guided-service.ts`, `Member.covenantProgress` e notas em `MissionaryCoordinationMeeting` / `friendInfo.notes`.
**Spec afetada:** [`_reversa_sdd/coordenacao-missionaria/design.md`]
**Pergunta:** Quais papéis exatos podem visualizar notas individuais de coordenação missionária (`coordinationNotes` e `friendInfo.notes`) no modelo com RLS (`02.03`), e há prazo de retenção/anonimização após encerramento de ações ou saída do membro?
**Impacto:** Define as políticas RLS granulares por `unit_id`, escopo `missionary_coordination` e nível Estaca, além de regras de minimização de dados sensíveis (`01.10` / `02.03`).

✅ Respondida
**Resposta:** Manter as notas registradas no histórico (sem expurgo automático), aplicando isolamento estrito por `unit_id` e perfis autorizados via RLS na Fase `02.03`.
