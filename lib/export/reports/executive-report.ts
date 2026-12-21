import { Member } from '../../types';
import { getUnitAnalytics } from '../../analytics/unit-metrics';
import { format, parseISO } from 'date-fns';
import { 
  ExecutiveReportData, 
  ExecutiveReportOptions, 
  ExecutiveLimitedList, 
  ExecutiveRetentionData,
  MemberParticipationData, 
  OrganizationSummaryData 
} from './types';
import { getAttendanceCategory } from './unit-report';
import { getMemberAttendanceGroup, getMemberAgeSummary } from '../../utils';
import {
  DEFAULT_ACTIVITY_MEETINGS_WINDOW,
  formatActivityWindowCriteria,
} from '../../services/stake-system-settings';

export const CANONICAL_ORGANIZATION_ORDER = [
  'Primária',
  'Moças',
  'Quóruns do Sacerdócio Aarônico',
  'Sociedade de Socorro',
  'Quórum de Élderes',
  'Sem organização identificada'
] as const;

/**
 * Preparador de dados para o Relatório Executivo de Reunião.
 * Transforma e sintetiza as métricas da unidade sem recalcular regras de negócio,
 * limitando listas nominais para adequação a um documento executivo de 2-3 páginas.
 */
export function getExecutiveReportData(
  unitName: string,
  periodLabel: string,
  analytics: ReturnType<typeof getUnitAnalytics>,
  allMembers: Member[],
  options?: ExecutiveReportOptions
): ExecutiveReportData {
  const generatedAt = options?.generatedAt || new Date().toISOString();

  // 1. Total de membros nominais elegíveis (exclui amigos da igreja e membros sem frequência ativa)
  const nominalMembers = allMembers.filter(m => !m.isFriendOfChurch && m.participatesInAttendance !== false);
  const totalMembers = nominalMembers.length;

  // Mapa de busca de membros
  const membersMap = new Map<string, Member>();
  for (const m of allMembers) {
    if (!membersMap.has(m.id)) {
      membersMap.set(m.id, m);
    }
  }

  // 2. Resumo executivo (médias e pico)
  let peakAttendance = 0;
  let peakDate: string | null = null;
  if (analytics.evolutionChart && analytics.evolutionChart.length > 0) {
    const maxPoint = analytics.evolutionChart.reduce((max, current) => 
      current.total > max.total ? current : max,
      analytics.evolutionChart[0]
    );
    peakAttendance = maxPoint.total;
    peakDate = maxPoint.label;
  }

  const summary = {
    averageAttendance: analytics.summary.avg,
    averageDifference: analytics.comparison ? analytics.comparison.percentChange : analytics.summary.avgDiff,
    uniqueParticipants: analytics.summary.unique,
    totalMembers,
    peakAttendance,
    peakDate,
    completedMeetings: analytics.quality.completed
  };

  // 3. Evolução no período
  const evolution = (analytics.evolutionChart || []).map(point => ({
    date: point.label,
    total: point.total,
    members: point.membros,
    visitors: point.amigos,
    online: point.transmissao
  }));

  // 4. Distribuição de constância
  const pStats = analytics.retention.participationStats;
  const highCount = pStats['Alta constância']?.length || 0;
  const variableCount = pStats['Constância variável']?.length || 0;
  const lowCount = pStats['Baixa constância']?.length || 0;
  const noRecentCount = pStats['Sem participação recente']?.length || 0;
  const classifiedMembersCount = highCount + variableCount + lowCount + noRecentCount;

  const constancy = {
    high: {
      count: highCount,
      percentage: classifiedMembersCount > 0 ? (highCount / classifiedMembersCount) * 100 : 0
    },
    variable: {
      count: variableCount,
      percentage: classifiedMembersCount > 0 ? (variableCount / classifiedMembersCount) * 100 : 0
    },
    low: {
      count: lowCount,
      percentage: classifiedMembersCount > 0 ? (lowCount / classifiedMembersCount) * 100 : 0
    },
    noRecentParticipation: {
      count: noRecentCount,
      percentage: classifiedMembersCount > 0 ? (noRecentCount / classifiedMembersCount) * 100 : 0
    },
    unclassifiedCount: Math.max(
      0,
      totalMembers - classifiedMembersCount
    ),
    membersWithoutBase: analytics.retention.membersWithoutBase ?? 0
  };

  // 5. Listas nominais limitadas de acompanhamento e alertas
  const dropMembersList = analytics.alerts?.dropMembers || [];
  const isDropMember = (id: string) => dropMembersList.some((d: any) => d.id === id);

  const createMemberParticipationData = (
    member: Member,
    forcedCategory?: MemberParticipationData['category'],
    forcedAttentionStatus?: 'drop' | 'none',
    forcedContext?: string
  ): MemberParticipationData => {
    const stats = analytics.retention.memberStats ? analytics.retention.memberStats[member.id] : null;
    const eligible = stats ? stats.totalEligible : analytics.quality.completed;
    const present = stats ? stats.presentCount : 0;
    const percentage = eligible > 0 ? (present / eligible) * 100 : 0;

    const category = forcedCategory ?? getAttendanceCategory(member.id, percentage, eligible, pStats);
    const isDrop = isDropMember(member.id);
    const attentionStatus = forcedAttentionStatus ?? (isDrop ? 'drop' : 'none');

    let context = forcedContext;
    if (!context) {
      if (attentionStatus === 'drop') {
        context = 'Redução recente';
      } else if (category === 'zero') {
        context = 'Sem participação recente';
      } else if (category === 'low') {
        context = 'Baixa constância';
      } else if (category === 'medium') {
        context = 'Constância variável';
      } else if (category === 'high') {
        context = 'Alta constância';
      }
    }

    const ageSummary = getMemberAgeSummary(member);
    const org = getMemberAttendanceGroup(member);

    return {
      memberId: member.id,
      name: member.fullName,
      organization: org,
      eligibleMeetings: eligible,
      presentMeetings: present,
      percentage: Math.round(percentage),
      category,
      attentionStatus,
      context,
      ageText: ageSummary.ageText || undefined,
      lastPresence: (member as any).lastPresenceDate ?? undefined,
      phone: options?.includeContactInfo ? member.phone : undefined
    };
  };

  const buildLimitedList = (
    sourceItems: (Member | string)[],
    limit: number,
    itemMapper: (item: Member | string) => MemberParticipationData | null
  ): ExecutiveLimitedList => {
    const seenIds = new Set<string>();
    const uniqueItems: MemberParticipationData[] = [];

    for (const item of sourceItems) {
      const mapped = itemMapper(item);
      if (mapped && !seenIds.has(mapped.memberId)) {
        seenIds.add(mapped.memberId);
        uniqueItems.push(mapped);
      }
    }

    const total = uniqueItems.length;
    const members = uniqueItems.slice(0, limit);
    const shown = members.length;
    const remaining = Math.max(0, total - shown);

    return {
      total,
      shown,
      remaining,
      members,
      items: members
    };
  };

  // Redução recente: máx 8 membros
  const dropRecent = buildLimitedList(dropMembersList, 8, (item) => {
    const member = typeof item === 'string' ? membersMap.get(item) : item;
    if (!member) return null;
    return createMemberParticipationData(member, undefined, 'drop', 'Redução recente');
  });

  // Baixa constância: máx 8 membros
  const lowParticipationList = pStats['Baixa constância'] || [];
  const lowParticipation = buildLimitedList(lowParticipationList, 8, (item) => {
    const member = typeof item === 'string' ? membersMap.get(item) : item;
    if (!member) return null;
    const isDrop = isDropMember(member.id);
    return createMemberParticipationData(
      member, 
      'low', 
      isDrop ? 'drop' : 'none', 
      isDrop ? 'Redução recente' : 'Baixa constância'
    );
  });

  // Sem participação recente: máx 8 membros
  const noRecentList = pStats['Sem participação recente'] || [];
  const noRecentParticipation = buildLimitedList(noRecentList, 8, (item) => {
    const member = typeof item === 'string' ? membersMap.get(item) : item;
    if (!member) return null;
    const isDrop = isDropMember(member.id);
    return createMemberParticipationData(
      member, 
      'zero', 
      isDrop ? 'drop' : 'none', 
      'Sem participação recente'
    );
  });

  // Retornos recentes: máx 5 membros
  const returnedMembersList = analytics.alerts?.returnedMembers || [];
  const returnedRecent = buildLimitedList(returnedMembersList, 5, (item) => {
    const member = typeof item === 'string' ? membersMap.get(item) : item;
    if (!member) return null;
    return createMemberParticipationData(member, undefined, 'none', 'Retorno recente');
  });

  // Sem presença recente na unidade (4+ domingos consecutivos no histórico)
  const absent4PlusList = analytics.alerts?.absent4PlusMembers || [];
  const absent4Plus = buildLimitedList(absent4PlusList, 8, (item) => {
    const member = typeof item === 'string' ? membersMap.get(item) : item;
    if (!member) return null;
    const isDrop = isDropMember(member.id);
    return createMemberParticipationData(
      member,
      'zero',
      isDrop ? 'drop' : 'none',
      'Ausente 4+ domingos'
    );
  });

  const alerts = {
    dropRecent,
    lowParticipation,
    noRecentParticipation,
    returnedRecent,
    absent4Plus
  };

  // 6. Organizações na ordem canônica oficial
  const orgAverages = analytics.groupAttendance?.orgAverages || [];
  const officialCanonical = [
    'Primária',
    'Moças',
    'Quóruns do Sacerdócio Aarônico',
    'Sociedade de Socorro',
    'Quórum de Élderes'
  ];

  const officialOrgs: OrganizationSummaryData[] = officialCanonical.map(canonicalName => {
    const match = orgAverages.find(o => 
      o.originalName === canonicalName || 
      (canonicalName === 'Quórum de Élderes' && o.originalName.toLowerCase() === 'quórum de élderes')
    );

    const orgMembers = allMembers.filter(m => 
      !m.isFriendOfChurch && 
      m.participatesInAttendance !== false && (
        getMemberAttendanceGroup(m) === canonicalName || 
        (canonicalName === 'Quórum de Élderes' && getMemberAttendanceGroup(m) === 'Quórum de élderes') ||
        (match && getMemberAttendanceGroup(m) === match.originalName)
      )
    );
    const uniqueOrgMembers = Array.from(new Map(orgMembers.map(m => [m.id, m])).values());
    const memberCount = match && match.memberIds && match.memberIds.length > 0 
      ? match.memberIds.length 
      : uniqueOrgMembers.length;

    const rawParticipationRate = memberCount > 0 && match?.avg != null && match.avg >= 0
      ? (match.avg / memberCount)
      : 0;
    const participationRate = Math.min(1, rawParticipationRate);

    return {
      organizationName: canonicalName,
      totalMembers: memberCount,
      averageAttendance: match?.avg ?? 0,
      participationRate,
      members: []
    };
  });

  const naoDefinidoMembers = allMembers.filter(m => 
    !m.isFriendOfChurch && 
    m.participatesInAttendance !== false && 
    getMemberAttendanceGroup(m) === "Não definido"
  );
  const uniqueNaoDefinido = Array.from(new Map(naoDefinidoMembers.map(m => [m.id, m])).values());

  const semOrg: OrganizationSummaryData = {
    organizationName: "Sem organização identificada",
    totalMembers: uniqueNaoDefinido.length,
    averageAttendance: -1,
    participationRate: null,
    members: []
  };

  const organizations: OrganizationSummaryData[] = [...officialOrgs, semOrg];

  // 7. Retenção de membros novos (se fornecida via options)
  let retention: ExecutiveRetentionData | undefined = undefined;
  if (options?.retention) {
    const ret = options.retention;
    const pStart = ret.period?.startDate
      ? format(parseISO(ret.period.startDate), 'dd/MM/yyyy')
      : '';
    const pEnd = ret.period?.endDate
      ? format(parseISO(ret.period.endDate), 'dd/MM/yyyy')
      : '';
    const rPeriodLabel = pStart && pEnd ? `${pStart} a ${pEnd}` : 'Últimos 12 meses';

    const rawNominal = ret.nominalList || ret.listaNominal || [];
    const inactiveMembers = rawNominal
      .filter((m: any) => !m.isActive && !m.ativo)
      .slice(0, 6)
      .map((m: any) => {
        const memObj = m.member || membersMap.get(m.memberId);
        let formattedBaptism = '—';
        if (m.baptismDate) {
          const clean = String(m.baptismDate).split('T')[0];
          const pts = clean.split('-');
          formattedBaptism = pts.length === 3 ? `${pts[2]}/${pts[1]}/${pts[0]}` : clean;
        }
        return {
          name: m.fullName || memObj?.fullName || 'Membro',
          organization: memObj ? getMemberAttendanceGroup(memObj) : 'Não definido',
          baptismDate: formattedBaptism,
        };
      });

    const configuredWindow =
      ret.activityMeetingsWindow ?? DEFAULT_ACTIVITY_MEETINGS_WINDOW;
    retention = {
      retentionRate: ret.retentionRate ?? 0,
      activeCount: ret.activeCount ?? 0,
      totalBaptized: ret.totalBaptized ?? 0,
      inactiveCount: ret.inactiveCount ?? 0,
      periodLabel: rPeriodLabel,
      criteriaDescription:
        ret.criteria || formatActivityWindowCriteria(configuredWindow),
      consideredMeetingsCount: ret.consideredMeetings?.count ?? 0,
      inactiveMembers,
    };
  }

  const meetingBreakdown = (analytics.meetingBreakdown || []).map((item) => ({
    name: item.name,
    type: (item.isMainMeeting ? 'main' : 'group') as 'main' | 'group',
    average: Math.round(item.averageAttendance),
    sessionsCount: item.meetingsCount,
    peak: item.uniqueParticipants,
    uniqueParticipants: item.uniqueParticipants,
  }));

  const qCompleted = analytics.quality?.completed ?? 0;
  const qNoMeeting = analytics.quality?.noMeeting ?? 0;
  const qNotRecorded = analytics.quality?.notRecorded ?? 0;
  const parsedManualDiff = Number.parseFloat(analytics.quality?.avgDifference ?? '0');
  const qualityStats = {
    completed: qCompleted,
    noMeeting: qNoMeeting,
    notRecorded: qNotRecorded,
    totalExpected: qCompleted + qNoMeeting + qNotRecorded,
    avgManualDiff: analytics.quality?.manualComparisons && Number.isFinite(parsedManualDiff) ? parsedManualDiff : null,
  };

  return {
    unitName,
    periodLabel,
    generatedAt,
    summary,
    evolution,
    constancy,
    alerts,
    organizations,
    retention,
    meetingBreakdown,
    qualityStats,
    familySummary: options?.familySummary ?? null,
    callingsSummary: options?.callingsSummary ?? null,
    aaronicPriesthood: options?.aaronicPriesthood ?? null,
  };
}
