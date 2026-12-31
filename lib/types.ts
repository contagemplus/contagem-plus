export type Role = 'unidade' | 'estaca';

export interface User {
  id: string;
  username: string;
  role: Role;
  unitId?: string; // Only for 'unidade' role
  stakeId?: string; // Vínculo opcional, sem alterar login e permissões
}

export interface Stake {
  id: string;
  name: string;
  status: 'active' | 'inactive';
  createdAt: string;
  updatedAt: string;
}

export interface Unit {
  id: string;
  name: string;
  active: boolean;
  stakeId?: string; // Compatível com unidades legadas
}

/**
 * Reunião local vinculada a uma unidade responsável.
 *
 * Um grupo não é uma Unit e não possui cadastro próprio de membros. A lista
 * nominal continua sendo obtida por responsibleUnitId. O vínculo é mantido
 * mesmo quando o grupo é encerrado para que frequências antigas continuem
 * interpretáveis.
 */
export type UnitGroupStatus = 'active' | 'inactive';

export interface UnitGroup {
  id: string;
  name: string;
  responsibleUnitId: string;
  dayOfWeek: string;
  time: string;
  location: string;
  locationDetails?: {
    street?: string;
    number?: string;
    neighborhood?: string;
    city?: string;
    state?: string;
    complement?: string;
    zipCode?: string;
  };
  onlineUrl?: string;
  status: UnitGroupStatus;
  createdAt: string;
  updatedAt: string;
  inactivatedAt?: string;
}

export type Gender = 'M' | 'F';

export type AttendanceGroup =
  | 'Primária'
  | 'Moças'
  | 'Quóruns do Sacerdócio Aarônico'
  | 'Sociedade de Socorro'
  | 'Quórum de élderes'
  | 'Não definido';

export type AgeRange =
  | '0-8'
  | '9-11'
  | '12-17'
  | '18-30'
  | '31-45'
  | '46-59'
  | '60+'
  | 'Não informado';

export interface Address {
  street?: string;
  number?: string;
  complement?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
  zipCode?: string;
}

/**
 * Vínculo histórico entre uma pessoa e uma unidade ao longo do tempo.
 * Permite saber em quais períodos a pessoa pertenceu a cada unidade,
 * viabilizando transferências futuras sem alterar nem perder o passado.
 */
export interface MemberUnitHistoryEntry {
  unitId: string;
  startDate: string; // Data ISO YYYY-MM-DD ou ISO string
  endDate?: string;  // Data ISO YYYY-MM-DD ou ISO string (undefined indica a unidade atual/ativa)
  notes?: string;    // Observação opcional do movimento (ex: "Transferência administrativa")
}

export interface Member {
  id: string;
  unitId: string; // Unidade atual (mantido para compatibilidade total com o sistema)
  fullName: string;
  gender: Gender;
  birthDate?: string;
  birthDay?: number | null;
  birthMonth?: number | null;
  birthYear?: number | null;
  ageRange?: AgeRange;
  address?: Address | string;
  adultOrganizationManual?: 'elders_quorum' | 'relief_society' | null;
  attendanceGroup?: AttendanceGroup;
  phone?: string;
  contactAvailability?: string;
  participatesInAttendance: boolean;
  createdAt: string;
  updatedAt: string;

  // Histórico de unidades vinculadas
  unitHistory?: MemberUnitHistoryEntry[];

  // Amigos da Igreja (Visitantes)
  isFriendOfChurch?: boolean;
  baptismDate?: string;
  memberStatus?: 'amigo_da_igreja' | 'novo_membro' | 'membro';
  friendInfo?: {
    beingTaughtByMissionaries?: boolean;
    howMet?: string;
    invitedBy?: string;
    invitedByName?: string;
    responsibleOrg?: string;
    notes?: string;
    baptismDate?: string;
    targetBaptismDate?: string;
    convertedToMember?: boolean;
  };
  ministrationNotes?: string;

  // Acompanhamento de Recém-Converso (Sacerdócio Aarônico para homens batizados há menos de 1 ano)
  hasAaronicPriesthood?: boolean;
  aaronicPriesthoodDate?: string;

  /** Progresso persistente no Caminho do Convênio entre reuniões de coordenação missionária */
  covenantProgress?: MemberCovenantProgress;

  /** Identificador do UnitGroup ativo para o qual o membro está prioritariamente designado. */
  assignedGroupId?: string;
}

export interface MemberWardFriend {
  memberId?: string;
  name: string;
}

export type OneTimeCovenantMilestoneKey =
  | 'postBaptismLessonsStatus'
  | 'churchAccount'
  | 'tithingOrientationStatus'
  | 'familySearchAccount'
  | 'ordinanceCardStatus'
  | 'firstTempleTripStatus'
  | 'endowmentStatus'
  | 'aaronicPriesthoodStatus'
  | 'melchizedekPriesthoodStatus';

export interface MemberCovenantProgress {
  churchAccount?: 'aguardando_nrm' | 'precisa_ajuda' | 'ativa';
  tithingOrientationStatus?: 'precisa_orientacao' | 'orientacao_agendada' | 'orientado';
  familySearchAccount?: 'nao_conectada' | 'apoio_agendado' | 'conectada';
  templeRecommendStatus?: 'aguardando_entrevista' | 'entrevista_agendada' | 'emitida';
  ordinanceCardStatus?: 'em_preparacao' | 'pronto';
  firstTempleTripStatus?: 'planejando' | 'agendada' | 'realizada';
  aaronicPriesthoodStatus?: 'aguardando_entrevista' | 'entrevista_agendada' | 'entrevistado' | 'ordenado';
  melchizedekPriesthoodStatus?: 'aguardando_aaronico' | 'em_preparacao' | 'entrevistado_bispo' | 'ordenado_elder';
  ministeringStatus?: 'sem_dupla' | 'designada_sem_contato' | 'em_contato';
  ministeringNames?: string;
  postBaptismLessonsStatus?: 'a_iniciar' | 'em_andamento' | 'concluidas';
  endowmentStatus?: 'convidar_curso' | 'em_curso' | 'entrevista_encaminhada' | 'investidura_realizada';
  callingProgressStatus?: 'aguardando' | 'sugerir_bispado' | 'atribuicao_pontual' | 'chamado_ativo';
  callingAssignmentDetail?: string;
  seminaryStatus?: 'convidar' | 'matriculado_aguardando' | 'frequentando' | 'nao_se_aplica';
  instituteStatus?: 'convidar' | 'inscrito' | 'frequentando' | 'nao_se_aplica';
  wardFriends?: MemberWardFriend[];
  coordinationNotes?: string;
  coordinationNotesUpdatedAt?: string;
  milestoneCompletedAt?: Partial<Record<OneTimeCovenantMilestoneKey, string>>;
  updatedAt?: string;
}

/** Patch de atualização de marcos que admite string vazia ou null para desmarcar um marco salvo. */
export type CovenantProgressPatch = {
  [K in keyof MemberCovenantProgress]?: MemberCovenantProgress[K] | '' | null;
};

export interface AttendanceSession {
  id: string;
  unitId: string;
  /** Ausente nas reuniões principais da unidade; preenchido nas reuniões de grupo. */
  groupId?: string;
  notes?: string;
  sessionDate: string; // ISO string YYYY-MM-DD
  visitorsCount: number;
  identifiedVisitorIds?: string[];
  numericCount?: number;
  onlineCount?: number;
  noSacrament?: boolean;
  isStakeConference?: boolean;
  status?: 'completed' | 'no_meeting' | 'not_recorded';
  justificationReason?: string;
  callListCountAtMeeting?: number;
  rosterSnapshot?: string[];
  _version?: number;
  createdAt: string;
  updatedAt: string;
}

export interface AttendanceRecord {
  id: string;
  sessionId: string;
  memberId: string;
  present: boolean;
  memberNameSnapshot: string;
  memberGenderSnapshot?: Gender;
  memberBirthYearSnapshot?: number | null;
  memberBirthMonthSnapshot?: number | null;
  memberAdultOrganizationSnapshot?: 'elders_quorum' | 'relief_society' | null;
  attendanceGroupSnapshot?: AttendanceGroup;
}

// `grupo` permanece temporariamente por compatibilidade com perfis legados.
// Novos grupos vinculados devem usar UnitGroup e nunca uma Unit independente.
export type UnitType = 'ala' | 'ramo' | 'missao' | 'grupo';

export interface UnitMeeting {
  id: string;
  name: string;
  dayOfWeek: string;
  time: string;
  location?: string;
  onlineUrl?: string;
  notes?: string;
}

export interface LeadershipPosition {
  id: string;
  title: string;
  name?: string;
  phone?: string;
  isOpen?: boolean;
  memberId?: string;
  nameSnapshot?: string;
  phoneSnapshot?: string;
  designation?: string;
}

export interface LeadershipGroup {
  id: string;
  groupName: string;
  positions: LeadershipPosition[];
}

export interface MissionaryCoordination {
  dayOfWeek?: string;
  time?: string;
  location?: string;
  onlineUrl?: string;
  notes?: string;
}

export interface UnitProfile {
  unitId: string;
  unitType: UnitType;
  parentUnitName?: string;
  location: {
    street?: string;
    number?: string;
    neighborhood?: string;
    city?: string;
    state?: string;
    complement?: string;
    addressLine1?: string; // Legacy fallback
    addressLine2?: string; // Legacy fallback
    zipCode?: string;
    mapUrl?: string;
  };
  sacramentMeeting: {
    dayOfWeek: string;
    time: string;
    location?: string;
    onlineUrl?: string;
  };
  missionaryCoordination?: MissionaryCoordination;
  otherMeetings: UnitMeeting[];
  socialLinks?: {
    instagram?: string;
    calendar?: string;
    facebook?: string;
    whatsappGroup?: string;
  };
  leadership: LeadershipGroup[];
  updatedAt: string;
}

export interface UnitCalling {
  id: string;
  unitId: string;
  organization: string; // Tópico principal (ex: Bispado e Secretários, Quórum de Élderes)
  subtopic?: string;     // Subtópico opcional (ex: Secretários, Professores, Atividades)
  title: string;
  memberId?: string;
  memberName?: string;
  memberUnitId?: string;
  memberUnitName?: string;
  dateAssigned?: string;
  order?: number;
  isCustom?: boolean;    // true se adicionado pelo líder ou marcado como (Chamado Personalizado)
  sameAsBispo?: boolean; // true para "Presidente do Quórum de Sacerdotes"
  designation?: string;  // Designação opcional de conselheiro (ex: Obra Missionária, Templo e História da Família)
  createdAt: string;
  updatedAt: string;
}

/**
 * ==================================================
 * FAMÍLIAS DA UNIDADE (CONCEITO DE FAMÍLIA)
 * ==================================================
 * Agrupamento familiar de pessoas com parentesco próximo que moram
 * na mesma residência (Pai, Mãe, Filhos).
 */
export type FamilyRole = 'pai' | 'mae' | 'filho' | 'outro';

export interface FamilyMemberLink {
  memberId: string;
  role: FamilyRole;
  addedAt?: string;
}

export interface UnitFamily {
  id: string;
  unitId: string;
  name: string; // Apenas um sobrenome para identificação (ex: "Lopes", "Silva")
  leaderMemberId?: string; // Membro referência organizacional da família (ou vazio se vago)
  members: FamilyMemberLink[];
  createdAt: string;
  updatedAt: string;
}

/**
 * Entidades e tipos da camada administrativa da Estaca (Módulo SUMO).
 */
export type StakeOrganizationType =
  | 'sociedade_socorro'
  | 'quorum_elderes'
  | 'rapazes'
  | 'mocas'
  | 'primaria'
  | 'escola_dominical'
  | 'jovens_adultos'
  | 'obra_missionaria'
  | 'templo_historia_familia'
  | 'sumo_conselho'
  | 'presidencia_estaca'
  | 'outro';

export interface StakeOrganization {
  id: string;
  stakeId: string;
  name: string;
  type: StakeOrganizationType | string;
  status: 'active' | 'inactive';
  displayOrder?: number;
  createdAt: string;
  updatedAt: string;
}

export type StakeCallingStatus = 'active' | 'released';

export interface StakeCalling {
  id: string;
  stakeId: string;
  organizationId: string;
  memberId: string;
  title: string;
  status: StakeCallingStatus;
  sustainedAt?: string;
  createdAt: string;
  releasedAt?: string;
  updatedAt?: string;
  notes?: string;
}

export type StakeAssignmentStatus = 'active' | 'completed';



export type StakeSumoResponsibilityType = 'VA' | 'RT' | 'MORDOMIA' | 'ORGANIZACAO';

export interface StakeSumoResponsibility {
  id: string;
  type: StakeSumoResponsibilityType;
  code: string;
  label: string;
}

export interface StakeSumoProfile {
  id: string;
  stakeId: string;
  memberId: string;
  responsibilities: StakeSumoResponsibility[];
  isAuditor: boolean;
  notes?: string;
  // Dados administrativos do perfil do Sumo Conselho
  reportSunday?: string;
  supportDate?: string;
  unitId?: string;
  quorumType?: string;
  stakeLeaderId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StakeAssignment {
  id: string;
  stakeId: string;
  memberId: string;
  title: string;
  responsibilityType: string;
  relatedUnitIds?: string[];
  relatedOrganizationId?: string;
  startDate: string;
  endDate?: string;
  status: StakeAssignmentStatus;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type StakeCouncilMeetingStatus = 'scheduled' | 'completed' | 'canceled';
export type CouncilMeetingFormat = 'online' | 'in_person';

export interface CouncilMeetingTopicItem {
  id?: string;
  title: string;
  discussion?: string;
  direction?: string;
}

export interface CouncilCallingAction {
  id?: string;
  personName: string;
  callingName: string;
  gender?: 'M' | 'F';
  type: 'unit' | 'stake';
  unitId?: string;
  unitName?: string;
  responsibleLeaderId?: string;
  responsibleLeaderName?: string;
  targetUnitIds?: string[];
  targetUnitNames?: string[];
}

export interface CouncilMeetingScheduleItem {
  sunday: number; // 1, 2, 3, 4, 5
  hasMeeting: boolean;
  time?: string;
  format?: CouncilMeetingFormat;
  locationOrUrl?: string;
  description?: string;
  reason?: string;
}

export interface StakeCouncilRegularSchedule {
  stakeId: string;
  items: CouncilMeetingScheduleItem[];
  defaultOnlineUrl?: string;
  updatedAt?: string;
}

export interface StakeCouncilMeeting {
  id: string;
  stakeId: string;
  date: string;
  /** Campos opcionais mantêm compatibilidade com reuniões administrativas antigas. */
  time?: string;
  location?: string;
  onlineUrl?: string;
  meetingFormat?: CouncilMeetingFormat;
  status: StakeCouncilMeetingStatus;
  attendeeMemberIds?: string[];
  createdAt: string;
  updatedAt: string;
  agendaTopics?: string[];
  notes?: string;
  /** Registro institucional da ata da reunião do Conselho. */
  presidedBy?: string;
  conductedBy?: string;
  firstPrayer?: string;
  firstPrayerMemberId?: string;
  spiritualMessage?: string;
  spiritualMessageSpeaker?: string;
  spiritualMessageSpeakerId?: string;
  closingPrayer?: string;
  closingPrayerMemberId?: string;
  minuteTopics?: CouncilMeetingTopicItem[];
  callingsSustained?: CouncilCallingAction[];
  callingsReleased?: CouncilCallingAction[];
  releasesNote?: string;
  sustainingsNote?: string;
  simplifiedAffairs?: boolean;
  announcements?: string[];
  conclusions?: string;
}



export interface StakeMissionCoordination {
  id: string;
  stakeId: string;
  date: string;
  title?: string;
  location?: string;
  onlineUrl?: string;
  participantMemberIds?: string[];
  unitIds?: string[];
  discussionSummary?: string;
  notes?: string;
  authorId?: string;
  authorName?: string;
  nextMeetingDate?: string;
  createdAt: string;
  updatedAt: string;
}

export type StakeScheduleStatus = 'draft' | 'published' | 'completed' | 'canceled';

export interface StakeScheduleTopic {
  id: string;
  title: string;
  link?: string;
  notes?: string;
}



export type StakeConferenceStatus = 'draft' | 'scheduled' | 'completed' | 'canceled';

export interface StakeConference {
  id: string;
  stakeId: string;
  title: string;
  year: number;
  month?: number; // 5 (Maio) ou 11 (Novembro)
  semester?: 'first' | 'second';
  theme?: string;
  scripture?: string;
  presidingAuthority?: string;
  presidingAuthorityRole?: string;
  isPlanned?: boolean;
  unitColors?: Record<string, string>; // unitId -> cor do adesivo (ex: 'Azul', 'Verde', 'Amarelo')
  status: StakeConferenceStatus;
  createdAt: string;
  updatedAt: string;
}

export interface UnitConference {
  id: string;
  stakeId: string;
  unitId: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm
  customLocation?: string;
  customOnlineUrl?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type StakeConferenceSessionType =
  | 'opening_event'
  | 'youth_session'
  | 'leadership_session'
  | 'adult_session'
  | 'general_session'
  | 'custom';

export interface StakeConferenceSessionHymn {
  id: string;
  sessionId: string;
  type: 'opening' | 'sacrament' | 'intermediate' | 'closing' | 'special';
  hymnNumber?: number;
  hymnTitle: string;
  hymnId?: string;
  performerType: 'congregation' | 'choir' | 'solo';
  performerName?: string;
  order: number;
}

export interface StakeConferenceContent {
  id: string;
  conferenceId: string;
  openingPrayer?: string;
  closingPrayer?: string;
  devotionalSpeaker?: string;
  devotionalSummary?: string;
  generalNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StakeConferenceSessionSpeaker {
  id: string;
  sessionId: string;
  name: string;
  role?: string;
  memberId?: string;
  topic?: string;
  order: number;
  removed?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MelchizedekOrdinationCandidate {
  id: string;
  name: string;
  office: 'elder' | 'high_priest' | string;
  unitName?: string;
  sustained?: boolean;
}

export interface StakeOfficerSustaining {
  id: string;
  name: string;
  calling: string;
  sustained?: boolean;
}

export interface StakeOfficerRelease {
  id: string;
  name: string;
  calling: string;
  voteOfThanks?: boolean;
}

export interface StakeConferenceSpeakerItem {
  id: string;
  name: string;
  role?: string;
  topic?: string;
  expectedTime?: string;
  block?: 'first' | 'second';
}

export interface StakeConferenceSession {
  id: string;
  conferenceId: string;
  type: StakeConferenceSessionType;
  title: string;
  date: string;
  startTime?: string;
  location?: string;
  onlineUrl?: string;
  presidingAuthority?: string;
  presidingAuthorityRole?: string;
  conductingLeader?: string;
  conductingLeaderRole?: string;
  theme?: string;
  scripture?: string;
  description?: string;
  responsibleOrganizations?: string[]; // Para atividade de abertura (ex: Rapazes, Moças)
  activityTheme?: string;

  // Ata canônica da Sessão da Conferência da Estaca:
  preludeMusic?: string; // Prelúdio
  chorister?: string; // Regente
  organist?: string; // Pianista / Organista
  signLanguageInterpreter?: string; // Intérprete de sinais (LIBRAS)
  
  // Abertura
  welcomeAndAnnouncements?: string;
  openingHymnTitle?: string;
  openingHymnNumber?: number;
  openingPrayer?: string;

  // Assuntos da Estaca / Apoios e Ordenações
  hasStakeAffairs?: boolean;
  generalOfficersSustained?: boolean; // Apoio às Autoridades Gerais e Setentas de Área
  stakeOfficersSustained?: boolean; // Apoio aos Oficiais da Estaca
  melchizedekOrdinations?: MelchizedekOrdinationCandidate[]; // Apoios para o Sacerdócio de Melquisedeque (Élderes e Sumos Sacerdotes)
  stakeReleases?: StakeOfficerRelease[]; // Desobrigações e votos de agradecimento
  stakeSustainings?: StakeOfficerSustaining[]; // Novos chamados apoiados na estaca

  // Mensagens do Evangelho e Música
  speakersList?: StakeConferenceSpeakerItem[]; // Oradores organizados
  intermediateHymnTitle?: string;
  intermediateHymnNumber?: number;
  intermediateHymnType?: 'congregation' | 'choir' | 'special';
  intermediatePerformer?: string; // Coral ou Solista (ex: Coral da Estaca)

  // Encerramento
  closingHymnTitle?: string; // Último hino
  closingHymnNumber?: number;
  closingPrayer?: string; // Oração de encerramento
  postludeMusic?: string; // Pós-lúdio

  minuteNotes?: string; // Ata/observações livres da reunião
  hymns?: StakeConferenceSessionHymn[];
  createdAt: string;
  updatedAt: string;
}

export interface ConferenceAssignment {
  id: string;
  conferenceId: string;
  /** Referência administrativa ao líder designado quando disponível. */
  leaderId?: string;
  leaderIds?: string[];
  /** Nome do líder designado para exibição. */
  leaderName?: string;
  leaderNames?: string[];
  /** Unidade relacionada à responsabilidade, quando aplicável. */
  unitId?: string;
  /** Tipo da responsabilidade administrativa (recepção, transmissão etc.). */
  type: string;
  /** Observações administrativas sem caráter de tarefa. */
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StakeConferenceTransmissionUnit {
  id: string;
  conferenceId: string;
  sessionId?: string;
  unitId: string;
  isTransmission: boolean; // true = capela própria por transmissão, false = presencial na sede da estaca
  responsibleLeaderId?: string;
  responsibleLeaderName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ConferenceAttendance {
  id: string;
  conferenceId: string;
  sessionId?: string;
  unitId: string;
  quantity: number;
  recordedBy?: string;
  recordedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ConferenceAttendanceEntry {
  id: string;
  stakeId?: string;
  conferenceId: string;
  sessionId: string;
  unitId: string; // unitId real ou CONFERENCE_VISITORS_UNIT_ID
  isVisitors?: boolean;
  recordedByUserId?: string;
  recordedByName: string;
  sectorLabel?: string;
  delta: number;
  clientOperationId: string;
  batchOperationId: string;
  createdAt: string;
  updatedAt: string;
}

export interface ConferenceAttendanceBatchDeltaItem {
  unitId: string;
  delta: number;
  clientOperationId?: string;
}

export interface RecordConferenceAttendanceBatchInput {
  conferenceId: string;
  sessionId: string;
  deltas: Record<string, number> | ConferenceAttendanceBatchDeltaItem[];
  recordedByUserId?: string;
  recordedByName?: string;
  sectorLabel?: string;
  batchOperationId?: string;
}

export interface RecordConferenceAttendanceBatchResult {
  batchOperationId: string;
  totals: Record<string, number>;
  entries: ConferenceAttendanceEntry[];
  insertedCount: number;
  replayedCount: number;
  queuedOffline: boolean;
  sundaySyncedUnits: number;
}

export interface ConferenceSessionContributorSummary {
  key: string;
  recordedByName: string;
  sectorLabel?: string;
  totalAdded: number;
  entryCount: number;
  lastCreatedAt: string;
}

export interface StakeSpeakingProgram {
  id: string;
  stakeId: string;
  date: string;
  status: StakeScheduleStatus;
  topics?: StakeScheduleTopic[];
  generalNotes?: string;
  specialType?: 'none' | 'general_conference' | 'stake_conference' | 'custom';
  specialDescription?: string;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

export interface StakeSpeakingAssignment {
  id: string;
  programId: string;
  responsibleUnitId: string;
  groupId?: string;
  /** Referência administrativa ao líder da Estaca, quando disponível. */
  speakerLeaderId?: string;
  speakerMemberId?: string;
  speakerName?: string;
  speakerRole?: string;
  assignmentNotes?: string;
  status: 'scheduled' | 'completed' | 'canceled';
  isWardConference?: boolean;
  createdAt: string;
  updatedAt: string;
}

/**
 * Status semanal do acompanhamento da coordenação missionária.
 */
export type MissionaryCoordinationWeekStatus = 'completed' | 'not_completed' | 'not_informed' | 'not_applicable';

/**
 * Entidade de controle mensal das reuniões de coordenação missionária (preparada para Supabase).
 */
export interface MissionaryCoordinationStatus {
  id: string;
  stakeId: string;
  unitId: string;
  month: number; // 1 a 12
  year: number; // e.g. 2026
  week1: MissionaryCoordinationWeekStatus;
  week2: MissionaryCoordinationWeekStatus;
  week3: MissionaryCoordinationWeekStatus;
  week4: MissionaryCoordinationWeekStatus;
  week5?: MissionaryCoordinationWeekStatus;
  week6?: MissionaryCoordinationWeekStatus;
  updatedBy?: string;
  updatedAt: string;
}

export interface MissionaryMeetingParticipant {
  memberId?: string;
  name: string;
  callingTitle?: string;
  present: boolean;
}

export interface MissionaryCoordinationAction {
  id: string;
  stakeId: string;
  unitId: string;
  meetingId?: string; // Reunião de origem
  topicKey?: string;
  what: string;       // Ação combinada
  who: string;        // Responsável
  whoId?: string;
  how?: string;       // Forma de realização
  when: string;       // Prazo amigável (ex: "Até o próximo domingo")
  dueDate?: string;   // Data concreta ISO (ex: "2026-10-25")
  whoFollowsUp?: string; // Quem acompanha
  relatedPersonId?: string;
  relatedPersonName?: string;
  relatedCategory?: 'amigo' | 'novo_membro' | 'retornando' | 'geral';
  status: 'planned' | 'in_progress' | 'completed' | 'reviewed' | 'not_completed' | 'unverified' | 'cancelled';
  outcome?: 'achieved' | 'needs_follow_up' | 'change_approach' | 'unassessed';
  notes?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

export interface MissionaryPersonDiscussion {
  personId: string;
  personName: string;
  category: 'amigo' | 'novo_membro' | 'retornando';
  answers: Record<string, string>; // Pergunta -> Resposta rápida selecionada
  covenantProgressPatch?: CovenantProgressPatch;
  friendUpdates?: {
    beingTaughtByMissionaries?: boolean;
    targetBaptismDate?: string;
  };
  actionsCreatedIds?: string[];
  notes?: string;
}

export interface MissionaryGeneralTopics {
  progressReportUpdated?: 'sim' | 'nao' | 'nao_se_aplica';
  newReferrals?: 'sim' | 'nao';
  newReferralsDetail?: string;
  convertReferral?: 'sim' | 'nao';
  convertReferralDetail?: string;
  visitingOpportunities?: 'sim' | 'nao';
  visitingOpportunitiesDetail?: string;
  youthInvolvement?: 'sim' | 'nao';
  youthInvolvementDetail?: string;
  wardCouncilMatters?: 'sim' | 'nao';
  wardCouncilMattersDetail?: string;
  stakeSupportNeeded?: 'sim' | 'nao';
  stakeSupportNeededDetail?: string;
  fiveNamesInitiative?: 'em_andamento' | 'pausada' | 'nao_utilizada';
  previousWardCouncilStatus?: 'resolvido' | 'manter';
  previousStakeSupportStatus?: 'resolvido' | 'manter';
}

/**
 * Entidade de registro individual de reunião de coordenação missionária (preparada para Supabase).
 */
export interface MissionaryCoordinationMeeting {
  id: string;
  stakeId: string;
  unitId: string;
  date: string; // AAAA-MM-DD
  time?: string;
  month: number; // 1 a 12
  weekNumber: number; // 1, 2, 3, 4
  format: 'presencial' | 'online';
  location?: string;
  onlineLink?: string;
  leaderId?: string;
  leaderName?: string;
  notes?: string;
  createdBy?: string;
  createdByUserId?: string;
  createdAt: string;
  updatedAt?: string;

  // Campos da Reunião Guiada
  isDraft?: boolean;
  participants?: MissionaryMeetingParticipant[];
  reviewedActionUpdates?: Array<{
    actionId: string;
    status: MissionaryCoordinationAction['status'];
    outcome?: MissionaryCoordinationAction['outcome'];
    notes?: string;
    what?: string;
    who?: string;
    whoId?: string;
    when?: string;
  }>;
  discussions?: MissionaryPersonDiscussion[];
  generalTopics?: MissionaryGeneralTopics;
  newActionItemIds?: string[];
  summarySnapshot?: {
    totalDiscussed: number;
    actionsPlanned: number;
    actionsReviewed: number;
    pendingActionsCount: number;
  };
}

export interface SacramentalMeetingRecord {
  id: string;
  unitId: string;
  groupId?: string;
  groupName?: string;
  date: string;
  createdAt: string;
  updatedAt: string;
  _version?: number;

  // Aba 1: Informações
  time?: string;
  unitName?: string;
  unitType?: 'ala' | 'ramo';
  presidedBy?: string;
  presidedById?: string;
  conductedBy?: string;
  conductedById?: string;
  isFastAndTestimony?: boolean;

  // Aba 2: Abertura
  welcomeAndAcknowledgments?: string;
  announcements?: string;
  chorister?: string;
  choristerId?: string;
  organist?: string;
  organistId?: string;
  openingHymn?: string;
  openingHymnId?: string;
  openingHymnNumber?: number;
  openingPrayer?: string;
  openingPrayerId?: string;

  // Aba 3: Assuntos da Ala e Estaca
  releases?: { id: string; person: string; personId?: string; gender?: string; calling: string }[];
  sustainings?: { id: string; person: string; personId?: string; gender?: string; calling: string }[];
  ordinations?: { id: string; name: string; nameId?: string; office: string }[];
  welcomes?: {
    id: string;
    personFamily: string;
    personFamilyId?: string;
    type: 'mudanca' | 'novo_membro';
    quantity?: 'uma_pessoa' | 'mais_pessoas' | 'familia';
    gender?: 'M' | 'F' | 'grupo' | 'familia';
    templateUsed?: string;
    finalGeneratedText?: string;
  }[];
  welcomeSupportText?: string;
  simplifiedAffairs?: boolean;

  // Aba 4: Sacramento
  sacramentHymn?: string;
  sacramentHymnId?: string;
  sacramentHymnNumber?: number;

  // Aba 5: Mensagens do Evangelho
  messages?: { id: string; person: string; personId?: string; type: 'mensagem' | 'testemunho'; theme?: string; expectedTime?: string; }[];
  specialHymn?: string;
  specialHymnId?: string;
  specialHymnNumber?: number;
  specialHymnAfterMessageIndex?: number;

  // Aba 6: Encerramento
  closingMessage?: string;
  closingHymn?: string;
  closingHymnId?: string;
  closingHymnNumber?: number;
  closingPrayer?: string;
  closingPrayerId?: string;
}

export interface Hymn {
  id: string;
  number: number;
  title: string;
  category: string;
  collection: string;
}

export interface WelcomeMemberTemplates {
  unitId: string;
  maleTemplate: string;
  femaleTemplate: string;
  pluralTemplate: string;
  familyTemplate: string;
  supportTemplate: string;
  convertMaleTemplate?: string;
  convertFemaleTemplate?: string;
  convertPluralTemplate?: string;
  convertFamilyTemplate?: string;
  convertSupportTemplate?: string;
}

export interface RetroactivePermission {
  id: string;
  token: string;
  stakeId: string;
  unitId: string;
  targetSunday: string;
  reason: string;
  createdAt: string;
  expiresAt?: string;
  usedAt?: string;
  status: 'active' | 'used' | 'expired' | 'revoked';
}

/**
 * Entidades do Módulo de Gerenciamento de Contas e Convites
 */
export type AccessArea = 'estaca' | 'unidade';

export type StakeCallingOption =
  | 'Presidente da Estaca'
  | 'Primeiro Conselheiro'
  | 'Segundo Conselheiro'
  | 'Secretário'
  | 'Sumo Conselheiro';

export type HighCouncilAssignmentType = 'unidade' | 'quorum_elderes';

export interface HighCouncilDetails {
  responsibleUnitId: string;
  responsibleUnitName: string;
  assignmentType: HighCouncilAssignmentType;
  responsibleCounselorTitle: string;
  responsibleCounselorName: string;
  responsibilities: string[];
  isAuditor: boolean;
}

export type AccountAccessMode = 'geral' | 'restrito';

export type UnitAccessScope = 'full' | 'missionary_coordination';

export type HighCouncilUnitsScope = 'assigned_unit' | 'all_units';

export type ModuleCardAccessLevel = 'alterar' | 'visualizar' | 'indisponivel';

export interface AccountModuleCardPermissions {
  conselho: Record<string, ModuleCardAccessLevel>;
  gestao: Record<string, ModuleCardAccessLevel>;
}

export interface UserAccountPermissions {
  accessMode: AccountAccessMode;
  modules: AccountModuleCardPermissions;
  unitFullAccess: boolean;
  unitAccessScope?: UnitAccessScope;
  highCouncilUnitScope?: HighCouncilUnitsScope;
  highCouncilMissionaryScope?: HighCouncilUnitsScope;
  updatedAt?: string;
}

export type AccountStatus = 'pending' | 'active' | 'inactive';

export interface UserAccount {
  id: string;
  memberId: string;
  memberName: string;
  memberUnitId: string;
  memberUnitName: string;
  username: string;
  phone?: string;
  supportDate?: string;
  accessArea: AccessArea;
  callingTitle: string;
  stakeId: string;
  unitId?: string;
  highCouncilDetails?: HighCouncilDetails;
  permissions?: UserAccountPermissions;
  isSystemAdmin?: boolean;
  email?: string;
  passwordHash?: string;
  status: AccountStatus;
  createdAt: string;
  activatedAt?: string;
  updatedAt: string;
}

export type InviteStatus = 'Pendente' | 'Utilizado' | 'Expirado' | 'Cancelado';

export interface UserInvite {
  id: string;
  accountId: string;
  username: string;
  memberName: string;
  token: string;
  createdAt: string;
  expiresAt: string;
  status: InviteStatus;
  usedAt?: string;
}

export type PasswordResetStatus = 'Pendente' | 'Utilizado' | 'Expirado';

export interface PasswordResetToken {
  id: string;
  accountId: string;
  username: string;
  memberName: string;
  email: string;
  token: string;
  createdAt: string;
  expiresAt: string;
  status: PasswordResetStatus;
  usedAt?: string;
}

/**
 * Reorganização de Unidades da Estaca
 */
export type UnitReorganizationStatus = 'draft' | 'completed' | 'cancelled';

export interface UnitReorganizationMemberSnapshot {
  memberId: string;
  fullName: string;
  sourceUnitId: string;
  sourceUnitName: string;
  destinationUnitId: string;
  destinationUnitName: string;
  familyName?: string;
  familyId?: string;
  isFriendOfChurch?: boolean;
}

export interface UnitReorganizationFamilyIssue {
  familyId: string;
  familyName: string;
  unitId: string;
  unitName: string;
  selectedMemberIds: string[];
  missingMemberIds: string[];
  missingMembers: { id: string; fullName: string; role: FamilyRole }[];
  totalMembersCount: number;
}

export interface UnitReorganizationAccountIssue {
  accountId: string;
  memberId: string;
  memberName: string;
  username: string;
  accessArea: AccessArea;
  callingTitle: string;
  unitId?: string;
  unitName?: string;
  isUnitAccount: boolean;
  isStakeAccount: boolean;
  status: 'blocks_execution' | 'preserved_stake';
  message: string;
}

export interface UnitReorganization {
  id: string;
  stakeId: string;
  destinationUnitId: string;
  destinationUnitName: string;
  sourceUnitIds: string[];
  sourceUnitNames: string[];
  effectiveDate: string; // YYYY-MM-DD
  status: UnitReorganizationStatus;
  selectedMemberIds: string[];
  explicitFamilyIds?: string[];
  transferredMembersSnapshot?: UnitReorganizationMemberSnapshot[];
  notes?: string;
  createdByMemberId?: string;
  createdByMemberName?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

/**
 * =========================================================
 * GUIA PRÁTICO DE COORDENAÇÃO MISSIONÁRIA (SUMO CONSELHO)
 * =========================================================
 */
export type MissionaryGuideBlockType =
  | 'subtitle'
  | 'paragraph'
  | 'list'
  | 'steps'
  | 'highlight'
  | 'questions'
  | 'references';

export interface MissionaryGuideStepItem {
  stepNumber: number;
  title: string;
  description: string;
  timing?: 'before' | 'during' | 'after' | string;
}

export interface MissionaryGuideReferenceItem {
  title?: string;
  source: string;
  section?: string;
  url: string;
  isOfficial?: boolean;
}

export interface MissionaryGuideBlock {
  id: string;
  type: MissionaryGuideBlockType;
  order: number;
  text?: string;
  title?: string;
  items?: string[];
  ordered?: boolean;
  steps?: MissionaryGuideStepItem[];
  references?: MissionaryGuideReferenceItem[];
  isOriginal?: boolean;
}

export interface MissionaryGuideTopic {
  id: string;
  title: string;
  description?: string;
  order: number;
  icon?: string;
  visible: boolean;
  isOriginal: boolean;
  blocks: MissionaryGuideBlock[];
}

export interface MissionaryGuideData {
  id: string;
  stakeId: string;
  version: number;
  updatedAt: string;
  title?: string;
  subtitle?: string;
  topics: MissionaryGuideTopic[];
}

/**
 * Parâmetros configuráveis de indicadores da Estaca (gerenciados em Gestão > Base de Dados & Backup).
 */
export interface StakeIndicatorSettings {
  stakeId: string;
  /** Quantidade de domingos/reuniões sacramentais recentes para classificar membro como Ativo vs Inativo (padrão: 12). */
  activityMeetingsWindow: number;
  updatedAt?: string;
}

export type ConferenceFormFieldType =
  | 'short_text'
  | 'paragraph'
  | 'single_choice'
  | 'multiple_choice'
  | 'select'
  | 'birth_date';

export type ConferenceFormFieldSystemRole =
  | 'full_name'
  | 'unit'
  | 'organization'
  | 'birth_date';

export interface ConferenceConfirmationFormField {
  id: string;
  label: string;
  type: ConferenceFormFieldType;
  required: boolean;
  options?: string[];
  placeholder?: string;
  imageUrl?: string;
  systemRole?: ConferenceFormFieldSystemRole;
}

export interface ConferenceFormDirectoryMember {
  ref: string;
  memberId: string;
  fullName: string;
  gender: Gender;
}

export interface ConferenceFormUnitDirectory {
  unitId: string;
  unitName: string;
  members: ConferenceFormDirectoryMember[];
}

export interface ConferenceFormSessionSnapshot {
  id: string;
  title: string;
  date: string;
  startTime?: string;
  location?: string;
}

export interface ConferenceConfirmationForm {
  id: string;
  token: string;
  stakeId: string;
  stakeName: string;
  conferenceId: string;
  conferenceTitle: string;
  title: string;
  description?: string;
  locationAddress?: string;
  locationMapsUrl?: string;
  headerImageUrl?: string;
  headerOgImageUrl?: string;
  headerImagePosition?: number;
  headerImageFit?: 'cover' | 'contain';
  themeColor?: string;
  themeBackgroundTone?: 'soft' | 'medium' | 'tinted' | 'neutral';
  sessionIds: string[];
  sessionsSnapshot: ConferenceFormSessionSnapshot[];
  transmissionUnitNames?: string[];
  fields: ConferenceConfirmationFormField[];
  unitDirectorySnapshot?: ConferenceFormUnitDirectory[];
  status: 'open' | 'closed';
  confirmationMessage?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ConferenceConfirmationResponse {
  id: string;
  formId: string;
  formToken: string;
  conferenceId: string;
  stakeId: string;
  memberName: string;
  unitName?: string;
  organization?: string;
  matchedMemberId?: string;
  birthDateIso?: string;
  selectedSessionIds: string[];
  answers: Record<string, string | string[]>;
  submittedAt: string;
}
