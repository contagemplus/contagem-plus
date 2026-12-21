# Dicionário de Dados Completo — Contagem+ (Fase 2: Archaeologist)

- **Versão de referência:** commit `5e18644` | tag `checkpoint-00.02-baseline`
- **Fontes primárias:** `lib/types.ts` (1343 linhas), `lib/storage.ts` (2180 linhas), `lib/server/*.ts`, `lib/services/*.ts`
- **Escala de confiança:** 🟢 CONFIRMADO | 🟡 INFERIDO | 🔴 LACUNA

---

## 1. Mapa de Armazenamento Local e Server-Side 🟢 CONFIRMADO

| Armazenamento | Chave / Caminho | Escopo | Conteúdo / Entidades | Observação |
|---|---|---|---|---|
| `LocalStorage` (principal) | `contagem_plus_data_v3` | Navegador | `DbData` completo (`users`, `stakes`, `units`, `groups`, `members`, `sessions`, `records`, etc. + `_version`) | Gerenciado por `LocalStorageDB` (`lib/storage.ts:62`) com OCC (`_version`) |
| `LocalStorage` (sessão) | `auth_user` | Navegador | Objeto `User` da sessão ativa | Lido/gravado por `AuthProvider` e `access-switching.ts` |
| `LocalStorage` (contexto) | `contagem_stake_user` | Navegador | `User` original da Estaca ao visitar Unidade | `access-switching.ts:52` |
| `LocalStorage` (UX login) | `contagem_last_login_unit` | Navegador | Último username/unidade usado no login | `app/login/page.tsx:54` |
| `LocalStorage` (atas) | `contagem_atas_sacramentais` | Navegador | Array `SacramentalMeetingRecord[]` | **Fora** de `DbData` (`lib/services/sacramental-minutes.ts:5`) |
| `LocalStorage` (atas seed) | `contagem_atas_demo_seeded_v1_<unitId>` | Navegador | Flag `'true'` de seed inicial das atas | `sacramental-minutes.ts:6` |
| `LocalStorage` (boas-vindas) | `contagem_welcome_templates` | Navegador | `WelcomeMemberTemplates[]` por `unitId` | `sacramental-minutes.ts:488` |
| `LocalStorage` (reorg lock) | `contagem_plus_reorg_lock` | Navegador | Lock temporário de execução atômica de reorganização | `unit-reorganization.ts:307` |
| `LocalStorage` (preferências) | `contagem_plus_notification_prefs_v1_<user>` | Navegador | Preferências de notificação da Estaca | `notification-preferences.ts:1` |
| `LocalStorage` (preferências) | `contagem_unit_notification_prefs_v1:<unitId>` | Navegador | Preferências de notificação da Unidade | `unit-notification-preferences.ts:27` |
| `LocalStorage` (push cache) | `contagem_push_subscription_v1` | Navegador | Cache da inscrição Web Push local | `pwa-notifications.ts:50` |
| `LocalStorage` (guias/escalas) | `contagem_plus_guide_override_<stakeId>`, `contagem_plus_guide_draft_<topicId>`, `STEWARDSHIP_HANDBOOK_OVERRIDE_PREFIX`, `getMissionaryGuideStorageKey`, `getScheduleStorageKey` | Navegador | Customizações locais de guias, mordomias e cache de escalas | `stake-sumo-guide.ts`, `guide-topic-editor.tsx`, `stake-stewardships-handbook.ts`, `stake-missionary-guide.ts`, `stake-schedules.ts` |
| `SessionStorage` | `contagem_unidades_confirmed`, `contagem_chunk_reload`, chave de rascunho de conferência | Aba/Sessão | Confirmação de gestão, anti-loop de `ChunkLoadError`, deltas temporários de conferência | `gestao-client.tsx`, `app/layout.tsx`, `conferencias/[id]/frequencia/page.tsx` |
| Arquivo JSON (Servidor) | `.data/conference-forms.json` + `.data/uploads/img_*` | Servidor Next.js | `{ forms: ConferenceConfirmationForm[], responses: ConferenceConfirmationResponse[] }` e imagens `.jpg/.png/.webp` | `lib/server/conference-forms-store.ts` (escrita atômica `.tmp` + `rename`) |
| Arquivo JSON (Servidor) | `.data/push-subscriptions.json` | Servidor Next.js | `StoredPushSubscription[]` | `lib/server/push-subscriptions-store.ts` |
| Arquivo Segredo (Servidor) | `.data/.session-secret` | Servidor Next.js | Chave hex 32 bytes para HMAC-SHA256 de `cf_admin_session` | `lib/server/conference-forms-security.ts` (fallback para `CONFERENCE_FORMS_SECRET`) |

---

## 2. Entidades do Núcleo (`DbData` em `lib/types.ts`) 🟢 CONFIRMADO

### 2.1 `User` (`lib/types.ts:1-9`)
| Campo | Tipo | Obrigatório | Observações / FKs |
|---|---|---|---|
| `id` | `string` | Sim | Identificador único |
| `username` | `string` | Sim | Nome de login |
| `role` | `'unidade' \| 'estaca'` | Sim | Papel base do sistema |
| `unitId` | `string` | Não | Obrigatório logicamente quando `role === 'unidade'` (FK → `Unit.id`) |
| `stakeId` | `string` | Não | Vínculo opcional à Estaca (FK → `Stake.id`) |

### 2.2 `Stake` (`lib/types.ts:11-17`)
| Campo | Tipo | Obrigatório | Observações |
|---|---|---|---|
| `id`, `name` | `string` | Sim | PK e nome da Estaca |
| `status` | `'active' \| 'inactive'` | Sim | Estado operacional |
| `createdAt`, `updatedAt` | `string` | Sim | ISO 8601 |

### 2.3 `Unit` (`lib/types.ts:19-24`) e `UnitGroup` (`lib/types.ts:34-57`)
| Entidade | Campos-chave | Tipos / Regras |
|---|---|---|
| `Unit` | `id: string`, `name: string`, `active: boolean`, `stakeId?: string` | Unidade eclesiástica (Ala/Ramo/Missão; `grupo` legado) |
| `UnitGroup` | `id`, `name`, `responsibleUnitId` (FK → `Unit.id`), `dayOfWeek`, `time`, `location`, `locationDetails?`, `onlineUrl?`, `status: 'active' \| 'inactive'`, `createdAt`, `updatedAt`, `inactivatedAt?` | Grupo vinculado à unidade responsável; não possui cadastro próprio de membros; mantém histórico após inativação |

### 2.4 `Member` (`lib/types.ts:94-194`)
| Campo | Tipo | Obrigatório | Observações / Regras |
|---|---|---|---|
| `id` | `string` | Sim | PK |
| `unitId` | `string` | Sim | Unidade atual (FK → `Unit.id`) |
| `fullName` | `string` | Sim | Nome completo formatado |
| `gender` | `'M' \| 'F'` | Sim | Sexo |
| `birthDate?`, `birthDay?`, `birthMonth?`, `birthYear?` | `string` / `number \| null` | Não | Suporta data completa ou parcial |
| `ageRange?` | `'0-8' \| '9-11' \| '12-17' \| '18-30' \| '31-45' \| '46-59' \| '60+' \| 'Não informado'` | Não | Faixa etária derivada/armazenada |
| `address?` | `Address \| string` | Não | Objeto estruturado ou string legada |
| `adultOrganizationManual?` | `'elders_quorum' \| 'relief_society' \| null` | Não | Override manual de organização adulta |
| `attendanceGroup?` | `AttendanceGroup` | Não | `'Primária' \| 'Moças' \| 'Quóruns do Sacerdócio Aarônico' \| 'Sociedade de Socorro' \| 'Quórum de élderes' \| 'Não definido'` |
| `phone?`, `contactAvailability?` | `string` | Não | Contato normalizado para padrão BR |
| `participatesInAttendance` | `boolean` | Sim | Define se entra na lista de chamada |
| `unitHistory?` | `MemberUnitHistoryEntry[]` | Não | Histórico temporal (`unitId`, `startDate`, `endDate?`, `notes?`) para apuração histórica sem perda |
| `isFriendOfChurch?` | `boolean` | Não | Identifica visitante/amigo da Igreja |
| `baptismDate?`, `memberStatus?` | `string` / `'amigo_da_igreja' \| 'novo_membro' \| 'membro'` | Não | Status derivado/armazenado |
| `friendInfo?` | Objeto (`beingTaughtByMissionaries?`, `howMet?`, `invitedBy?`, `invitedByName?`, `responsibleOrg?`, `notes?`, `baptismDate?`, `targetBaptismDate?`, `convertedToMember?`) | Não | Metadados missionários de visitantes |
| `ministrationNotes?` | `string` | Não | Notas de acompanhamento/ministração (dado sensível) |
| `hasAaronicPriesthood?`, `aaronicPriesthoodDate?` | `boolean`, `string` | Não | Acompanhamento de recém-converso |
| `covenantProgress?` | `MemberCovenantProgress` | Não | 18+ marcos do Caminho do Convênio + `milestoneCompletedAt` + `wardFriends` + `coordinationNotes` |
| `assignedGroupId?` | `string` | Não | FK opcional → `UnitGroup.id` ativo |
| `createdAt`, `updatedAt` | `string` | Sim | Timestamps ISO |

### 2.5 `AttendanceSession` e `AttendanceRecord` (`lib/types.ts:196-228`)
| Entidade | Campos principais | Observações / Invariantes |
|---|---|---|
| `AttendanceSession` | `id`, `unitId`, `groupId?`, `notes?`, `sessionDate` (`YYYY-MM-DD`), `visitorsCount: number`, `identifiedVisitorIds?: string[]`, `numericCount?`, `onlineCount?`, `noSacrament?: boolean`, `isStakeConference?: boolean`, `status?: 'completed' \| 'no_meeting' \| 'not_recorded'`, `justificationReason?`, `callListCountAtMeeting?`, `rosterSnapshot?: string[]`, `createdAt`, `updatedAt` | `groupId` ausente = reunião principal; presente = grupo vinculado. `rosterSnapshot` preserva a lista de chamada elegível no momento da reunião |
| `AttendanceRecord` | `id`, `sessionId` (FK → `AttendanceSession.id`), `memberId` (FK → `Member.id`), `present: boolean`, `memberNameSnapshot`, `memberGenderSnapshot?`, `memberBirthYearSnapshot?`, `memberBirthMonthSnapshot?`, `memberAdultOrganizationSnapshot?`, `attendanceGroupSnapshot?` | Snapshots garantem estabilidade histórica de indicadores mesmo após transferências ou mudanças de dados do membro |

### 2.6 `UnitProfile`, `UnitCalling` e `UnitFamily` (`lib/types.ts:232-346`)
- **`UnitProfile`:** `unitId` (PK/FK), `unitType` (`'ala' \| 'ramo' \| 'missao' \| 'grupo'`), `parentUnitName?`, `location`, `sacramentMeeting`, `missionaryCoordination?`, `otherMeetings: UnitMeeting[]`, `socialLinks?`, `leadership: LeadershipGroup[]`, `updatedAt`.
- **`UnitCalling`:** `id`, `unitId`, `organization`, `subtopic?`, `title`, `memberId?`, `memberName?`, `memberUnitId?`, `memberUnitName?`, `dateAssigned?`, `order?`, `isCustom?`, `sameAsBispo?`, `designation?`, `createdAt`, `updatedAt`. (Usado em `unitCallings` e `stakeLeadershipCallings`).
- **`UnitFamily`:** `id`, `unitId`, `name` (sobrenome), `leaderMemberId?`, `members: FamilyMemberLink[]` (`memberId`, `role: 'pai' \| 'mae' \| 'filho' \| 'outro'`, `addedAt?`), `createdAt`, `updatedAt`.

---

## 3. Entidades da Estaca, Conselho, Coordenação Missionária e Conferências (`lib/types.ts:351-916`) 🟢 CONFIRMADO

- **Organização & Sumo Conselho:**
  - `StakeOrganization`: `id`, `stakeId`, `name`, `type: StakeOrganizationType | string`, `status: 'active' | 'inactive'`, `displayOrder?`.
  - `StakeCalling`: `id`, `stakeId`, `organizationId`, `memberId`, `title`, `status: 'active' | 'released'`, `sustainedAt?`, `releasedAt?`, `notes?`.
  - `StakeSumoProfile`: `id`, `stakeId`, `memberId`, `responsibilities: StakeSumoResponsibility[]` (`type: 'VA' | 'RT' | 'MORDOMIA' | 'ORGANIZACAO'`, `code`, `label`), `isAuditor: boolean`, `reportSunday?`, `supportDate?`, `unitId?`, `quorumType?`, `stakeLeaderId?`.
  - `StakeAssignment`: `id`, `stakeId`, `memberId`, `title`, `responsibilityType`, `relatedUnitIds?`, `relatedOrganizationId?`, `startDate`, `endDate?`, `status: 'active' | 'completed'`.
- **Conselho da Estaca & Escalas de Discursantes:**
  - `StakeCouncilRegularSchedule`: `stakeId`, `items: CouncilMeetingScheduleItem[]` (`sunday: 1..5`, `hasMeeting`, `time?`, `format?`, `locationOrUrl?`), `defaultOnlineUrl?`.
  - `StakeCouncilMeeting`: `id`, `stakeId`, `date`, `time?`, `location?`, `onlineUrl?`, `meetingFormat?: 'online' | 'in_person'`, `status: 'scheduled' | 'completed' | 'canceled'`, `attendeeMemberIds?`, `minuteTopics?: CouncilMeetingTopicItem[]`, `callingsSustained?`, `callingsReleased?`, `presidedBy?`, `conductedBy?`, etc.
  - `StakeSpeakingProgram`: `id`, `stakeId`, `date`, `status: 'draft' | 'published' | 'completed' | 'canceled'`, `topics?: StakeScheduleTopic[]`, `specialType?`, `publishedAt?`.
  - `StakeSpeakingAssignment`: `id`, `programId`, `responsibleUnitId`, `groupId?`, `speakerLeaderId?`, `speakerMemberId?`, `speakerName?`, `status: 'scheduled' | 'completed' | 'canceled'`, `isWardConference?`.
- **Conferências (Estaca e Unidade):**
  - `StakeConference`: `id`, `stakeId`, `title`, `year`, `month?`, `semester?`, `unitColors?: Record<string, string>`, `status: 'draft' | 'scheduled' | 'completed' | 'canceled'`.
  - `StakeConferenceSession`: `id`, `conferenceId`, `type: StakeConferenceSessionType`, `title`, `date`, `startTime?`, `melchizedekOrdinations?`, `stakeReleases?`, `stakeSustainings?`, `speakersList?`, `hymns?: StakeConferenceSessionHymn[]`, campos musicais e de ata canônica.
  - `StakeConferenceSessionSpeaker`, `StakeConferenceContent`, `ConferenceAssignment`, `StakeConferenceTransmissionUnit`, `ConferenceAttendance`, `UnitConference`.
- **Coordenação Missionária:**
  - `StakeMissionCoordination`: `id`, `stakeId`, `date`, `unitIds?`, `participantMemberIds?`, `discussionSummary?`, `nextMeetingDate?`.
  - `MissionaryCoordinationStatus`: `id`, `stakeId`, `unitId`, `month` (1–12), `year`, `week1..week4` (e `week5?`, `week6?`): `'completed' | 'not_completed' | 'not_informed' | 'not_applicable'`.
  - `MissionaryCoordinationMeeting`: `id`, `stakeId`, `unitId`, `date`, `month`, `weekNumber`, `format: 'presencial' | 'online'`, `isDraft?`, `participants?: MissionaryMeetingParticipant[]`, `reviewedActionUpdates?`, `discussions?: MissionaryPersonDiscussion[]`, `generalTopics?: MissionaryGeneralTopics`, `newActionItemIds?`, `summarySnapshot?`, `createdByUserId?`.
  - `MissionaryCoordinationAction`: `id`, `stakeId`, `unitId`, `meetingId?`, `what`, `who`, `whoId?`, `how?`, `when`, `dueDate?`, `whoFollowsUp?`, `relatedPersonId?`, `relatedCategory?: 'amigo' | 'novo_membro' | 'retornando' | 'geral'`, `status`, `outcome?`.

---

## 4. Atas, Contas, Reorganizações, Configurações e Formulários Públicos (`lib/types.ts:918-1343`) 🟢 CONFIRMADO

- **Atas Sacramentais (armazenadas em `contagem_atas_sacramentais` / `contagem_welcome_templates`):**
  - `SacramentalMeetingRecord`: `id`, `unitId`, `groupId?`, `date`, metadados das 6 abas (Informações, Abertura, Assuntos da Ala/Estaca com `releases`/`sustainings`/`ordinations`/`welcomes`, Sacramento, Mensagens, Encerramento).
  - `Hymn`: `id`, `number`, `title`, `category`, `collection` (`lib/data/hymns.ts`).
  - `WelcomeMemberTemplates`: `unitId` + templates por gênero/quantidade/converso.
- **Permissão Retroativa & Configurações da Estaca:**
  - `RetroactivePermission`: `id`, `token`, `stakeId`, `unitId`, `targetSunday`, `reason`, `status: 'active' | 'used' | 'expired'`, `usedAt?`.
  - `StakeIndicatorSettings`: `stakeId`, `activityMeetingsWindow` (padrão `12` domingos recentes), `updatedAt?`.
  - `MissionaryGuideData` / `MissionaryGuideTopic` / `MissionaryGuideBlock`: conteúdo estruturado do Guia Prático.
- **Contas, Convites e Redefinição de Senha:**
  - `UserAccount`: `id`, `memberId`, `memberName`, `memberUnitId`, `memberUnitName`, `username`, `phone?`, `accessArea: 'estaca' | 'unidade'`, `callingTitle`, `stakeId`, `unitId?`, `highCouncilDetails?`, `permissions?: UserAccountPermissions`, `email?`, `passwordHash?`, `status: 'pending' | 'active' | 'inactive'`.
  - `UserInvite`: `id`, `accountId`, `username`, `memberName`, `token`, `expiresAt`, `status: 'Pendente' | 'Utilizado' | 'Expirado' | 'Cancelado'`, `usedAt?`.
  - `PasswordResetToken`: `id`, `accountId`, `username`, `memberName`, `email`, `token`, `expiresAt`, `status: 'Pendente' | 'Utilizado' | 'Expirado'`, `usedAt?`.
- **Reorganização de Unidades:**
  - `UnitReorganization`: `id`, `stakeId`, `destinationUnitId`, `sourceUnitIds[]`, `effectiveDate` (`YYYY-MM-DD`), `status: 'draft' | 'completed' | 'cancelled'`, `selectedMemberIds[]`, `explicitFamilyIds?`, `transferredMembersSnapshot?: UnitReorganizationMemberSnapshot[]`.
- **Formulários Públicos de Conferência (`DbData` + `.data/conference-forms.json`):**
  - `ConferenceConfirmationForm`: `id`, `token`, `stakeId`, `conferenceId`, `title`, `headerImageUrl?`, `headerOgImageUrl?`, `themeColor?`, `sessionIds[]`, `sessionsSnapshot[]`, `transmissionUnitNames?`, `fields: ConferenceConfirmationFormField[]`, `unitDirectorySnapshot?: ConferenceFormUnitDirectory[]`, `status: 'open' | 'closed'`.
  - `ConferenceConfirmationResponse`: `id`, `formId`, `formToken`, `conferenceId`, `stakeId`, `memberName`, `unitName?`, `organization?`, `matchedMemberId?`, `birthDateIso?`, `selectedSessionIds[]`, `answers: Record<string, string | string[]>`, `submittedAt`.
- **Push Subscriptions (`.data/push-subscriptions.json`):**
  - `StoredPushSubscription`: `endpoint`, `expirationTime: number | null`, `keys: { p256dh, auth }`, `scope: 'unidade' | 'estaca'`, `userId`, `unitId?`, `stakeId?`, `userAgent?`, `createdAt`, `updatedAt`.

---

## 5. Lacunas e Pontos de Atenção para Migração 🔴 LACUNA / 🟡 INFERIDO

1. 🔴 **Divergência de persistência local:** `SacramentalMeetingRecord` e `WelcomeMemberTemplates` vivem em chaves separadas (`contagem_atas_sacramentais` e `contagem_welcome_templates`) fora de `DbData` (`contagem_plus_data_v3`), exigindo atenção explícita no backup e na migração para Supabase.
2. 🔴 **Armazenamento híbrido já existente:** Formulários públicos de conferência e inscrições Web Push já gravam no filesystem do servidor Next.js (`.data/`), o que em ambiente serverless (Vercel) não é persistente entre deploys/instâncias sem migrar para Supabase Storage/Postgres.
3. 🟢 **`passwordHash` em `UserAccount` (implementação atual confirmada) / 🔴 (migração `02.04`):** `hashPassword` em `lib/services/account-management.ts:374-383` executa hash determinístico estilo djb2 com salt estático (`contagem_plus_salt_${password}_safe`) + 10 primeiros caracteres de Base64 UTF-8 da senha em `LocalStorage`, inadequado para produção e com substituição obrigatória por Supabase Auth na Fase `02.04`.
