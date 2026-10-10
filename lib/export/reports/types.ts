export interface UnitExportOptions {
  includeNominalList?: boolean;
  includeContactInfo?: boolean;
  retention?: any;
}

export interface NewMemberRetentionReportMember {
  memberId: string;
  name: string;
  baptismDate: string;
  organization: string;
  status: 'Ativo' | 'Inativo';
  isActive: boolean;
  lastPresenceDate: string | null;
}

export interface NewMemberRetentionReportData {
  periodLabel: string;
  startDate: string;
  endDate: string;
  criteriaDescription: string;
  consideredMeetingsCount: number;
  totalBaptized: number;
  activeCount: number;
  inactiveCount: number;
  retentionRate: number;
  members: NewMemberRetentionReportMember[];
}

export interface UnitReportData {
  unitName: string;
  periodLabel: string;
  
  // Overview
  averageAttendance: number;
  totalMembers: number;
  totalEligibleMeetings: number;
  maxAttendance: { value: number; date: string } | null;
  
  // Trend
  evolutionChart: Array<{ 
    date: string; 
    total: number;
    members: number;
    visitors: number;
    online: number;
  }>;
  
  // Organization Breakdown
  organizations: OrganizationSummaryData[];
  
  // Retention & Constancy
  constancyDistribution: {
    high: { count: number; percentage: number };
    medium: { count: number; percentage: number };
    low: { count: number; percentage: number };
    zero: { count: number; percentage: number };
  };

  presenceDistribution: Array<{
    presentCount: number;
    membersCount: number;
  }>;
  
  // Alerts
  needsAttentionCount: number;
  recentDropsCount: number;

  attentionMembers: MemberParticipationData[];
  highlightMembers: MemberParticipationData[];

  // Retenção de Membros Novos
  retention?: NewMemberRetentionReportData | null;
}

export interface OrganizationSummaryData {
  organizationName: string;
  totalMembers: number;
  averageAttendance: number;
  participationRate?: number | null;
  members: MemberParticipationData[];
}

export interface OrganizationReportData {
  organizationName: string;
  periodLabel: string;
  totalMembers: number;
  averageAttendance: number;
  totalEligibleMeetings: number;
  maxAttendance: { value: number; date: string } | null;
  
  constancyDistribution: {
    high: { count: number; percentage: number };
    medium: { count: number; percentage: number };
    low: { count: number; percentage: number };
    zero: { count: number; percentage: number };
  };
  
  members: MemberParticipationData[];
  attentionMembers: MemberParticipationData[];
  highlightMembers: MemberParticipationData[];
  
  history: {
    dates: string[];
    records: Array<{
      memberId: string;
      name: string;
      organization: string;
      presences: Record<string, string>;
      total: string;
      percentage: number;
    }>;
  };
}

export interface MemberParticipationData {
  memberId: string;
  name: string;
  organization: string;
  eligibleMeetings: number;
  presentMeetings: number;
  percentage: number;
  category: "high" | "medium" | "low" | "zero" | "new" | "unclassified";
  attentionStatus?: "drop" | "none";
  phone?: string;
  context?: string;
  ageText?: string;
  lastPresence?: string;
  lastPresenceIso?: string;
}

export interface ExecutiveLimitedList<T = MemberParticipationData> {
  total: number;
  shown: number;
  remaining: number;
  members: T[];
  items: T[];
}

export interface ExecutiveRetentionData {
  retentionRate: number;
  activeCount: number;
  totalBaptized: number;
  inactiveCount: number;
  periodLabel: string;
  criteriaDescription: string;
  consideredMeetingsCount: number;
}

/**
 * Estrutura preparada para a futura visão de Retenção da Estaca.
 * Agrupa os indicadores de retenção de membros novos por unidade.
 */
export interface StakeUnitRetentionSummary {
  unitId: string;
  unitName: string;
  baptized: number;
  batizados: number;
  active: number;
  ativos: number;
  inactive: number;
  inativos: number;
  retentionRate: number;
  retencao: number;
}

export interface StakeRetentionOverview {
  periodLabel: string;
  totalBaptized: number;
  totalActive: number;
  totalInactive: number;
  overallRetentionRate: number;
  units: StakeUnitRetentionSummary[];
}

export interface ExecutiveReportOptions extends UnitExportOptions {
  generatedAt?: string;
}

export interface ExecutiveReportData {
  unitName: string;
  periodLabel: string;
  generatedAt: string;

  summary: {
    averageAttendance: number;
    averageDifference: number | null;
    uniqueParticipants: number;
    totalMembers: number;
    peakAttendance: number;
    peakDate: string | null;
    completedMeetings: number;
  };

  evolution: Array<{
    date: string;
    total: number;
    members: number;
    visitors: number;
    online: number;
  }>;

  constancy: {
    high: { count: number; percentage: number };
    variable: { count: number; percentage: number };
    low: { count: number; percentage: number };
    noRecentParticipation: { count: number; percentage: number };
    unclassifiedCount: number;
    membersWithoutBase?: number;
  };

  alerts: {
    dropRecent: ExecutiveLimitedList;
    lowParticipation: ExecutiveLimitedList;
    noRecentParticipation: ExecutiveLimitedList;
    returnedRecent: ExecutiveLimitedList;
  };

  organizations: OrganizationSummaryData[];

  /** Indicador compacto e dados de retenção de membros novos para o relatório executivo */
  retention?: ExecutiveRetentionData;
}
