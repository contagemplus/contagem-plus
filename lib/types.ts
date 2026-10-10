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
    convertedToMember?: boolean;
  };
  ministrationNotes?: string;

  // Acompanhamento de Recém-Converso (Sacerdócio Aarônico para homens batizados há menos de 1 ano)
  hasAaronicPriesthood?: boolean;
  aaronicPriesthoodDate?: string;

  /** Identificador do UnitGroup ativo para o qual o membro está prioritariamente designado. */
  assignedGroupId?: string;
}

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
  status?: 'completed' | 'no_meeting' | 'not_recorded';
  justificationReason?: string;
  callListCountAtMeeting?: number;
  rosterSnapshot?: string[];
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
  dateAssigned?: string;
  order?: number;
  isCustom?: boolean;    // true se adicionado pelo líder ou marcado como (Chamado Personalizado)
  sameAsBispo?: boolean; // true para "Presidente do Quórum de Sacerdotes"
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
  type: 'unit' | 'stake';
  unitId?: string;
  unitName?: string;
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
  semester?: 'first' | 'second';
  theme?: string;
  scripture?: string;
  presidingAuthority?: string;
  status: StakeConferenceStatus;
  createdAt: string;
  updatedAt: string;
}

export type StakeConferenceSessionType =
  | 'opening_event'
  | 'youth_session'
  | 'leadership_session'
  | 'adult_session'
  | 'general_session';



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
  order: number;
  removed?: boolean;
  createdAt: string;
  updatedAt: string;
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
  theme?: string;
  scripture?: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ConferenceAssignment {
  id: string;
  conferenceId: string;
  /** Referência administrativa ao líder designado quando disponível. */
  leaderId?: string;
  /** Nome do líder designado para exibição. */
  leaderName?: string;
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
  sessionId: string;
  unitId: string;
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
  createdAt: string;
  updatedAt: string;
}

export interface StakeSpeakingProgram {
  id: string;
  stakeId: string;
  date: string;
  status: StakeScheduleStatus;
  topics?: StakeScheduleTopic[];
  generalNotes?: string;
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
  assignmentNotes?: string;
  status: 'scheduled' | 'completed' | 'canceled';
  createdAt: string;
  updatedAt: string;
}

/**
 * Status semanal do acompanhamento da coordenação missionária.
 */
export type MissionaryCoordinationWeekStatus = 'completed' | 'not_completed' | 'not_informed';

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
  updatedBy?: string;
  updatedAt: string;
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
  createdAt: string;
  updatedAt?: string;
}

export interface SacramentalMeetingRecord {
  id: string;
  unitId: string;
  groupId?: string;
  groupName?: string;
  date: string;
  createdAt: string;
  updatedAt: string;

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
  usedAt?: string;
  status: 'active' | 'used' | 'expired';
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
