import type {
  Member,
  MemberCovenantProgress,
  MemberWardFriend,
  MissionaryCoordinationAction,
  MissionaryCoordinationMeeting,
  MissionaryGeneralTopics,
  MissionaryMeetingParticipant,
  MissionaryPersonDiscussion,
  Unit,
} from '../../types';

export type PersonAgeGroup = 'child' | 'youth' | 'adult';

export interface PersonEligibilityInfo {
  ageGroup: PersonAgeGroup;
  eligibleForTempleBaptistry: boolean;
  eligibleForAaronicPriesthood: boolean;
  eligibleForMelchizedekPriesthood: boolean;
  eligibleForSeminary: boolean;
  eligibleForInstitute: boolean;
}

export type ResponsibleSuggestionContext =
  | 'default'
  | 'fellowship'
  | 'transport'
  | 'ministering'
  | 'seminary'
  | 'institute'
  | 'priesthood_aaronic'
  | 'priesthood_melchizedek'
  | 'endowment'
  | 'bishopric'
  | 'missionaries';

/**
 * Resolve termos naturais em português adaptados ao gênero e faixa etária da pessoa,
 * eliminando construções genéricas como "(a)", "(as)" ou "(os)".
 */
export interface PersonLanguageProfile {
  isFemale: boolean;
  isMale: boolean;
  isAdult: boolean;
  isYouth: boolean;
  isChild: boolean;
  memberArticleNoun: string;
  newMemberArticleNoun: string;
  friendTitle: string;
  ministeringTitle: string;
  ministeringPhrase: string;
  ministeringResponsibleLabel: string;
  ministeringNamesPlaceholder: string;
  youthPeerPhrase: string;
  organizationLabel: string;
}

export type PersonHistoryStage = 'amigo' | 'recem_converso' | 'membro_retornando';

export interface PersonHistoryTopicItem {
  id: string;
  kind: 'milestone' | 'action' | 'discussion' | 'friend_link' | 'note';
  label: string;
  detail?: string;
  date?: string;
  displayDate?: string;
  statusTone?: 'success' | 'primary' | 'warning' | 'neutral';
  removable?: boolean;
  sourceRef?: {
    milestoneField?: keyof MemberCovenantProgress;
    actionId?: string;
    meetingId?: string;
    questionKey?: string;
    isSavedNote?: boolean;
    isWardFriends?: boolean;
  };
}

export interface PersonHistoryTopicGroup {
  key: string;
  title: string;
  icon: string;
  items: PersonHistoryTopicItem[];
}

export interface PersonMissionaryHistory {
  stage: PersonHistoryStage;
  totalItemsCount: number;
  wardFriends: MemberWardFriend[];
  savedNotes?: string;
  savedNotesDate?: string;
  topics: PersonHistoryTopicGroup[];
  archivedObsoleteCount: number;
}

export interface GuidedEligiblePerson {
  id: string;
  fullName: string;
  category: 'amigo' | 'novo_membro' | 'retornando';
  gender?: 'M' | 'F';
  ageRange?: string;
  ageText?: string;
  ageGroup?: PersonAgeGroup;
  eligibleForTempleBaptistry?: boolean;
  eligibleForAaronicPriesthood?: boolean;
  eligibleForMelchizedekPriesthood?: boolean;
  eligibleForSeminary?: boolean;
  eligibleForInstitute?: boolean;
  organization?: string;
  callings?: string[];
  familyInfo?: {
    familyName: string;
    membersSummary?: string;
  };
  baptismDate?: string;
  durationText?: string;
  monthsSinceBaptism?: number;
  daysSinceBaptism?: number;
  isFirst15Days?: boolean;
  isFirst30Days?: boolean;
  phone?: string;
  friendInfo?: Member['friendInfo'];
  attendanceNotes?: string;
  recentSacramentCount?: number;
  recentSacramentWindow?: number;
  hasAaronicPriesthood?: boolean;
  aaronicPriesthoodDate?: string;
  covenantProgress?: MemberCovenantProgress;
  isPartMemberFamily?: boolean;
  lastDiscussionSummary?: {
    date: string;
    displayDate: string;
    answers: Record<string, string>;
    notes?: string;
    milestones?: string[];
  };
  personHistory?: PersonMissionaryHistory;
}

export interface WardResponsibleCallingOption {
  id: string;
  callingTitle: string;
  organization: string;
  memberId?: string;
  memberName?: string;
  label: string;
}

export interface WardResponsibleMemberOption {
  id: string;
  fullName: string;
  gender?: 'M' | 'F';
  organization?: string;
}

export interface WardResponsibleDirectory {
  callings: WardResponsibleCallingOption[];
  members: WardResponsibleMemberOption[];
}

export interface GuidedLastMeetingSummary {
  meetingId: string;
  date: string;
  displayDate: string;
  notes?: string;
  actionsPlannedCount: number;
  generalTopicsSummary?: {
    progressReportUpdated?: string;
    newReferrals?: boolean;
    convertReferral?: boolean;
    visitingOpportunities?: boolean;
    youthInvolvement?: boolean;
    wardCouncilMatters?: string;
    stakeSupportNeeded?: string;
  };
  resultsToVerifyCount: number;
}

export interface GuidedMeetingInitialData {
  unit: Unit;
  defaultDate: string;
  defaultTime: string;
  defaultFormat: 'presencial' | 'online';
  defaultLocationOrLink: string;
  suggestedParticipants: MissionaryMeetingParticipant[];
  friends: GuidedEligiblePerson[];
  recentConverts: GuidedEligiblePerson[];
  secondYearConverts: GuidedEligiblePerson[];
  returningMembers: GuidedEligiblePerson[];
  pendingActions: MissionaryCoordinationAction[];
  existingDraft?: MissionaryCoordinationMeeting | null;
  existingDraftActions?: MissionaryCoordinationAction[];
  lastMeetingSummary?: GuidedLastMeetingSummary | null;
  leaderPhone?: string;
  cleanLeaderPhone?: string;
  canEdit: boolean;
  responsibleDirectory: WardResponsibleDirectory;
}

export interface GuidedMeetingSubmitPayload {
  id?: string;
  meetingId?: string;
  stakeId: string;
  unitId: string;
  date: string;
  time?: string;
  format: 'presencial' | 'online';
  location?: string;
  onlineLink?: string;
  notes?: string;
  isDraft?: boolean;
  participants: MissionaryMeetingParticipant[];
  reviewedActions: Array<{
    actionId: string;
    status: MissionaryCoordinationAction['status'];
    outcome?: MissionaryCoordinationAction['outcome'];
    notes?: string;
    what?: string;
    who?: string;
    whoId?: string;
    when?: string;
  }>;
  discussions: MissionaryPersonDiscussion[];
  newActions: Array<
    Omit<MissionaryCoordinationAction, 'id' | 'stakeId' | 'unitId' | 'createdAt' | 'updatedAt'> & { id?: string }
  >;
  generalTopics: MissionaryGeneralTopics;
}

export interface MissionaryQualityMetrics {
  year: number;
  month: number;
  totalMeetingsMonth: number;
  activeUnitsCount: number;
  totalUnitsCount: number;
  totalPlannedActions: number;
  totalCompletedActions: number;
  totalPendingActions: number;
  monthNotCompletedCount: number;
  totalReviewedActions: number;
  evaluatedOutcomeCount: number;
  achievedOutcomeCount: number;
  continuedOutcomeCount: number;
  needsAdjustmentCount: number;
  unassessedOutcomeCount: number;
  activePendingActionsTotal: number;
  overdueNotCompletedCount: number;
  unitSupportNeeds: Array<{ unitId: string; unitName: string; need: string; notes?: string }>;
  unitSummaries: Array<{
    unitId: string;
    unitName: string;
    totalMeetingsMonth: number;
    actionsPlanned: number;
    actionsCompleted: number;
    actionsPending: number;
    achievedCount: number;
    continuedCount: number;
    evaluatedCount: number;
    unassessedCount: number;
    needsAdjustment: number;
    activePendingTotal: number;
    notCompletedCount: number;
  }>;
}

export type WhatsAppActionRef = {
  what: string;
  who: string;
  when?: string;
  topicKey?: string;
  relatedPersonId?: string;
  relatedPersonName?: string;
  relatedCategory?: 'amigo' | 'novo_membro' | 'retornando' | 'geral';
};

export type WhatsAppPersonMeta = Pick<
  GuidedEligiblePerson,
  | 'id'
  | 'fullName'
  | 'category'
  | 'gender'
  | 'ageGroup'
  | 'ageText'
  | 'durationText'
  | 'recentSacramentCount'
  | 'recentSacramentWindow'
  | 'friendInfo'
>;
