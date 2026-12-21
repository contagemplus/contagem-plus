# Domínio e Regras de Negócio — Contagem+ (Fase 3: Detective)

- **Versão de referência:** commit `5e18644` | tag `checkpoint-00.02-baseline`
- **Nota de arqueologia Git:** O repositório Git local foi inicializado na etapa `00.02` (`5e18644`); portanto, motivações históricas anteriores a esse commit são baseadas em comentários e contratos explícitos no código (🟡 INFERIDO quando deduzidas de comentários, 🟢 CONFIRMADO quando observadas em regras executáveis).
- **Escala de confiança:** 🟢 CONFIRMADO | 🟡 INFERIDO | 🔴 LACUNA

---

## 1. Glossário Oficial do Domínio 🟢 CONFIRMADO

| Termo | Definição no código | Referência |
|---|---|---|
| **Estaca** (`Stake`) | Unidade administrativa regional que agrupa diversas unidades (alas/ramos) e conselhos. | `lib/types.ts:11-17` |
| **Unidade** (`Unit`) | Congregação local (`ala`, `ramo`, `missao`, ou `grupo` legado). | `lib/types.ts:19-24,232` |
| **Grupo Vinculado** (`UnitGroup`) | Reunião local subordinada a uma `responsibleUnitId`. Não possui cadastro próprio de membros; utiliza o rol da unidade responsável e preserva histórico mesmo após inativação. | `lib/types.ts:26-57` |
| **Membro** (`Member`) | Pessoa vinculada a uma unidade, com histórico temporal (`unitHistory`), faixa etária, organização e marcos do Caminho do Convênio. | `lib/types.ts:101-149` |
| **Amigo da Igreja / Visitante** | Pessoa com `isFriendOfChurch: true` / `memberStatus: 'amigo_da_igreja'`, ou visitante contado/identificado em `AttendanceSession` (`visitorsCount`, `identifiedVisitorIds`). | `lib/types.ts:124-137,203-204` |
| **Novo Membro** | Pessoa batizada recentemente (`memberStatus: 'novo_membro'`, derivada por `baptismDate`). | `lib/types.ts:126`, `lib/analytics/member-status.ts` |
| **Família** (`UnitFamily`) | Agrupamento de membros residentes no mesmo lar (`pai`, `mae`, `filho`, `outro`) identificados por sobrenome. | `lib/types.ts:327-346` |
| **Chamado** (`UnitCalling` / `StakeCalling`) | Designação organizacional na unidade ou na estaca; sincroniza com `UnitProfile.leadership`. | `lib/types.ts:304-321,378-390` |
| **Sumo Conselho / Mordomia** | Líderes da estaca com atribuições `VA` (Visão/Acompanhamento), `RT` (Responsabilidade Territorial), `MORDOMIA` e `ORGANIZACAO`, além de auditoria (`isAuditor`). | `lib/types.ts:396-420` |
| **Ata Sacramental** (`SacramentalMeetingRecord`) | Registro estruturado em 6 abas (Informações, Abertura, Assuntos da Ala/Estaca, Sacramento, Mensagens, Encerramento). | `lib/types.ts:918-986` |
| **Coordenação Missionária** | Acompanhamento semanal (`week1..week6`), reunião guiada (`isDraft` ou concluída), ações e marcos do Caminho do Convênio (`MemberCovenantProgress`). | `lib/types.ts:792-916` |
| **Reorganização de Unidade** (`UnitReorganization`) | Transferência atômica de membros e famílias entre unidades de origem e destino com preservação histórica. | `lib/types.ts:1162-1180` |
| **Conferência & Formulário Público** | Conferência da Estaca/Unidade com sessões, transmissores e link público `/confirmar-presenca/[token]`. | `lib/types.ts:547-751,1301-1343` |

*Regra terminológica obrigatória:* a interface e a documentação adotam exclusivamente **"ministração"**, **"acompanhamento"** e **"liderança"** em vez de termos eclesiásticos genéricos não oficiais (`ministrationNotes`, `.agents/rules/layout-containers.md:29-31`).

---

## 2. Regras de Negócio e Invariantes Extraídos do Código

### 2.1 Frequência Dominical, Visitantes e Grupos Vinculados 🟢 CONFIRMADO
1. **Somente domingos:** `validateSave` bloqueia o salvamento de sessões em dias que não sejam domingo (`!isDateSunday(selectedDateStr)`), oferecendo o domingo anterior ou o próximo disponível (`lib/attendance-save-flow.ts:76-92`).
2. **Unicidade por escopo:** Não pode existir mais de uma sessão para a mesma tupla `(unitId, sessionDate, groupId)` (`lib/attendance-save-flow.ts:95-104`).
3. **Sem domingos futuros na sugestão de lacunas e exclusão de "hoje" nas médias passadas:** `validateSave` só sugere o domingo atual se hoje for domingo, nunca domingos futuros (`lib/attendance-save-flow.ts:149`); `getPastSundaysInRange` só considera domingos estritamente menores que a data de referência (`curStr < refStr`, `lib/attendance-utils.ts:207`).
4. **Regra do 1º domingo do mês:** No 1º domingo (`date.getDate() <= 7`), grupos vinculados participam conjuntamente da reunião sacramental principal (`lib/attendance-utils.ts:34-41`, `lib/attendance-new-flow.ts:136-151`).
5. **Exclusão de sessões sem reunião nas médias:** Apenas sessões com status `completed` compõem os cálculos médios em `lib/analytics/core.ts` (`no_meeting` e `not_recorded` não derrubam médias).
6. **Preservação histórica por snapshots e histórico temporal:** Cada `AttendanceRecord` grava snapshot nominal, gênero, nascimento e organização (`lib/types.ts:217-228`), e cada `AttendanceSession` grava `rosterSnapshot`. Transferências posteriores consultam `Member.unitHistory` (`lib/services/unit-history.ts`).
7. **Janela configurável de atividade:** O número de reuniões sacramentais recentes para classificar membro como ativo vs. inativo é configurado em `StakeIndicatorSettings.activityMeetingsWindow` com padrão `12` (`lib/types.ts:1250-1251`).

### 2.2 Contas, Convites e Alternância de Contexto 🟢 CONFIRMADO
8. **Formato e unicidade de username:** Login segue `^[a-z0-9]+(\.[a-z0-9]+)*$` com no mínimo 3 caracteres (`lib/services/account-management.ts:67-73`) e unicidade checada contra usuários legados e `userAccounts`.
9. **Uma conta ativa/pendente por membro:** `isMemberAccountActive` impede duplicação de conta ativa ou pendente para o mesmo `memberId`, permitindo reativação de conta inativa (`lib/services/account-management.ts:102-116`).
10. **Expiração de tokens locais:** Convites de ativação (`UserInvite`) expiram em **2 horas** (`lib/services/account-management.ts:256,568`); tokens de redefinição de senha (`PasswordResetToken`) expiram em **30 minutos** (`lib/services/account-management.ts:929`).
11. **Hash de senha em modo LocalStorage:** `hashPassword` executa simulação determinística em client-side (`lib/services/account-management.ts:374-375`) — **inadequado para autenticação em produção** (substituir por Supabase Auth na Fase 02).
12. **Troca de contexto com reload completo:** Alternar da Estaca para uma Unidade (ou retornar) salva `contagem_stake_user` e executa reload intencional fora do React para zerar estado em memória (`lib/services/access-switching.ts:300,330`).

### 2.3 Reorganização de Unidades 🟢 CONFIRMADO
13. **Bloqueio por divisão familiar ou conta ativa da unidade:** Antes de executar a transferência em lote, `detectReorganizationFamilyIssues` alerta famílias divididas e `detectReorganizationAccountIssues` detecta contas de unidade que bloqueiam a execução (`status: 'blocks_execution'`, `lib/types.ts:1158`).
14. **Lock + Transação Atômica + OCC:** `executeUnitReorganization` utiliza lock `contagem_plus_reorg_lock` em `LocalStorage` (`lib/services/unit-reorganization.ts:307-504`) combinado com `db.beginTransaction()` / `db.commitTransaction()` (que checa `_version` para evitar `CONCURRENCY_CONFLICT`, `lib/storage.ts:386-443`).

### 2.4 Coordenação Missionária e Rascunhos 🟢 CONFIRMADO
15. **Privacidade de rascunhos:** Reuniões guiadas salvas como `isDraft: true` têm visibilidade controlada por autor/permissão (`isMissionaryDraftVisibleToUser`, `lib/services/stake-mission-coordination.ts`).
16. **Trava de marcos únicos:** Marcos de evento único no Caminho do Convênio (`OneTimeCovenantMilestoneKey`) são travados após conclusão (`getOneTimeMilestoneLock`, `lib/services/missionary-guided-service.ts`).

### 2.5 Formulários Públicos de Conferência e Segurança API 🟢 CONFIRMADO
17. **Projeção pública estrita:** `GET /api/conference-forms/[token]` aplica `toPublicConferenceForm(form)`, removendo respostas e lista nominal interna de membros (`app/api/conference-forms/[token]/route.ts:45-46`).
18. **Proteções anti-abuso:** Submissão pública aplica rate limit por IP+token (`12` requisições/minuto), honeypot silencioso no campo `website`, limite de `15` pessoas por envio (`app/api/conference-forms/[token]/route.ts:66-120`) e validação de imagem por magic bytes (JPEG/PNG/WebP — bloqueando SVG/scripts) em `/api/conference-forms/upload` (`lib/server/conference-forms-security.ts:214-247`).
19. **Expiração automática pós-conferência:** `getEffectiveConferenceFormStatus` considera o formulário `'closed'` após passar a última data de sessão (`lib/services/conference-confirmation-forms.ts:423-470`).

### 2.6 Dívidas / Lacunas de Negócio Identificadas 🔴 LACUNA / 🟡 INFERIDO
- 🟢 **Autosave de rascunho na frequência sacramental (regra confirmada em `questions.md#pergunta-1`):** no código atual não há rascunho persistente separado para chamada dominical em andamento (diferente de `isDraft` em coordenação missionária, reorganização e conferências); o stakeholder confirmou em 2026-12-16 que a chamada dominical **deve possuir autosave** (implementação futura).
- 🔴 **Confiança da sessão administrativa da API de conferências:** `POST /api/conference-forms/session` aceita `{ userId, role }` enviados pelo cliente sem validação server-side contra banco de usuários, porque as contas atualmente vivem apenas no `LocalStorage` do navegador (`app/api/conference-forms/session/route.ts:15-31`).
