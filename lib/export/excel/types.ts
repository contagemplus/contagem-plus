import type {
  ExportAaronicPriesthoodSummary,
  ExportCallingsSummary,
  ExportFamilySummary,
  ExportMeetingBreakdownItem,
  ExportQualityStats,
} from '../reports/types';

export interface ExcelSummaryData {
  unitName: string;
  periodLabel: string;
  totalMembers: number;
  averageAttendance: number;
  averageDifference?: number | null;
  uniqueParticipants?: number;
  totalEligibleMeetings: number;
  maxAttendance: number;
  maxAttendanceDate: string;
  maxAttendanceDateIso?: string | null;
}

export interface ExcelParticipantData {
  name: string;
  organization: string;
  age: string;
  ageNumber?: number | null;
  presentMeetings: number;
  totalMeetings: number;
  percentage: number;
  lastPresence: string;
  lastPresenceIso?: string | null;
  classification: string;
  phone?: string;
}

export interface ExcelAttendanceHistoryData {
  name: string;
  organization: string;
  dates: { [date: string]: string };
  total: string;
  percentage: number;
  attendedCount?: number;
  eligibleCount?: number;
}

export interface ExcelConstancyData {
  name: string;
  organization: string;
  category: string;
  presentMeetings: number;
  totalMeetings: number;
}

export interface ExcelOrganizationData {
  organization: string;
  membersCount: number;
  averageAttendance: number | string | null;
  averagePercentage: number | string | null;
  cadastralStatus: string;
}

export interface ExcelFollowUpData {
  name: string;
  organization: string;
  category: string;
  participation: string;
  presentMeetings?: number;
  eligibleMeetings?: number;
  percentage?: number;
  phone?: string;
}

export interface ExcelNewMemberData {
  name: string;
  baptismDate: string;
  baptismDateIso?: string | null;
  organization: string;
  status: string;
  lastPresence: string;
  lastPresenceIso?: string | null;
  consideredPresences: string;
  aaronicStatus?: string;
}

export interface ExcelRetentionCohortData {
  monthLabel: string;
  total: number;
  active: number;
  inactive: number;
  retentionRate: number;
}

export interface ExcelRetentionSummaryData {
  retentionRate: number;
  activeCount: number;
  inactiveCount: number;
  totalBaptized: number;
  periodLabel: string;
  criteriaDescription: string;
  consideredMeetingsCount: number;
  members: ExcelNewMemberData[];
  cohorts: ExcelRetentionCohortData[];
}

export interface ExcelEvolutionPoint {
  dateLabel: string;
  dateIso?: string;
  members: number;
  visitors: number;
  online: number;
  total: number;
}

export interface ExcelReportData {
  unitName: string;
  periodLabel: string;
  includeContactInfo?: boolean;
  unclassifiedCount?: number;
  summary: ExcelSummaryData;
  evolution?: ExcelEvolutionPoint[];
  participants: ExcelParticipantData[];
  attendanceHistory: {
    dates: string[];
    records: ExcelAttendanceHistoryData[];
  };
  constancy: ExcelConstancyData[];
  organizations: ExcelOrganizationData[];
  followUp: ExcelFollowUpData[];
  retention?: ExcelRetentionSummaryData;
  meetingBreakdown?: ExportMeetingBreakdownItem[];
  qualityStats?: ExportQualityStats;
  familySummary?: ExportFamilySummary | null;
  callingsSummary?: ExportCallingsSummary | null;
  aaronicPriesthood?: ExportAaronicPriesthoodSummary | null;
}
