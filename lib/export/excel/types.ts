export interface ExcelSummaryData {
  unitName: string;
  periodLabel: string;
  totalMembers: number;
  averageAttendance: number;
  totalEligibleMeetings: number;
  maxAttendance: number;
  maxAttendanceDate: string;
}

export interface ExcelParticipantData {
  name: string;
  organization: string;
  age: string;
  presentMeetings: number;
  totalMeetings: number;
  percentage: number;
  lastPresence: string;
  classification: string;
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
}

export interface ExcelNewMemberData {
  name: string;
  baptismDate: string;
  organization: string;
  status: string;
  lastPresence: string;
  consideredPresences: string;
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

export interface ExcelReportData {
  unitName: string;
  periodLabel: string;
  summary: ExcelSummaryData;
  participants: ExcelParticipantData[];
  attendanceHistory: {
    dates: string[];
    records: ExcelAttendanceHistoryData[];
  };
  constancy: ExcelConstancyData[];
  organizations: ExcelOrganizationData[];
  followUp: ExcelFollowUpData[];
  retention?: ExcelRetentionSummaryData;
}
