import { AttendanceRecord, AttendanceSession, Member, UnitGroup } from '@/lib/types';
import { isCompleted, getCompletedSessions, getNumericOnlyPhysicalFallback, isStakeConferenceSession } from './session-helpers';
import { normalizeGroupId } from '@/lib/services/groups';

export function isMainMeetingSession(
  session: AttendanceSession,
  groups?: readonly UnitGroup[]
): boolean {
  if (!session.groupId) return true;
  if (!groups || groups.length === 0) return false;
  return !groups.some((g) => g.id === session.groupId);
}

export type AttributionReason =
  | 'assigned_group'   // Caso 1: membro designado e presente no seu grupo ativo
  | 'main_meeting'     // Caso 2 ou 3: presente na reunião principal (sem grupo ou ausente no grupo designado)
  | 'unassigned_group' // Caso 4: presente somente em grupo não designado
  | 'single_session'   // Caso 5: presente na única sessão realizada no domingo
  | 'absent';          // Não teve presença em nenhuma sessão realizada

export interface MemberSessionAttendanceDetail {
  sessionId: string;
  groupId?: string;
  isMainMeeting: boolean;
  /** Presença registrada nesta sessão específica (AttendanceRecord.present) */
  present: boolean;
  /** Alias explícito para presença registrada nesta sessão */
  isRegisteredPresent: boolean;
  /** Presença contabilizada na consolidação dominical da unidade */
  isAttributed: boolean;
  /** Alias explícito para presença contabilizada na consolidação */
  isCountedInConsolidation: boolean;
}

export interface ConsolidatedMemberPresence {
  memberId: string;
  memberName: string;
  assignedGroupId?: string;
  /** Presença consolidada no domingo (true se presente em pelo menos uma reunião) */
  present: boolean;
  /** Alias explícito para presença consolidada */
  isConsolidatedPresent: boolean;
  /** Sessão onde a presença dominical válida foi atribuída */
  selectedSessionId?: string;
  /** Alias explícito para a sessão onde a presença foi atribuída */
  attributedSessionId?: string;
  /** Grupo onde a presença foi atribuída (se aplicável) */
  selectedGroupId?: string;
  /** Alias explícito para o grupo onde a presença foi atribuída */
  attributedGroupId?: string;
  /** True se a presença foi atribuída na reunião principal */
  isMainMeeting?: boolean;
  /** Motivo da atribuição segundo as regras de prioridade */
  attributionReason: AttributionReason;
  /** Detalhe por sessão realizada no domingo (com presença registrada vs contabilizada) */
  participations: MemberSessionAttendanceDetail[];
  /** Quantidade de presenças registradas neste domingo */
  totalRegisteredPresences: number;
  /** True se o membro teve presença registrada em mais de uma reunião no domingo */
  hasDuplicatePresence: boolean;
}

export interface ConsolidatedDateResult {
  date: string;
  unitId: string;
  sessions: AttendanceSession[];
  completedSessions: AttendanceSession[];
  members: Record<string, ConsolidatedMemberPresence>;
  uniquePresentMemberIds: string[];
  totalNominalPresent: number;
  totalVisitors: number;
  totalOnline: number;
  totalPhysicalPresent: number;
  totalParticipation: number;
  numericOnlyTotal?: number;
  isStakeConference?: boolean;
  breakdown: {
    mainMeeting: {
      count: number;
      sessionId?: string;
    };
    groups: Record<
      string,
      {
        count: number;
        sessionId?: string;
        groupName?: string;
      }
    >;
  };
}

export interface CalculateConsolidatedAttendanceParams {
  date: string;
  unitId: string;
  sessions: readonly AttendanceSession[];
  records:
    | readonly AttendanceRecord[]
    | ((sessionId: string) => readonly AttendanceRecord[]);
  members: readonly Member[];
  groups?: readonly UnitGroup[];
}

/**
 * Consolida as presenças de uma unidade em um domingo específico onde pode haver
 * mais de uma frequência (reunião principal e um ou mais grupos vinculados).
 *
 * Cada membro da unidade conta no máximo UMA VEZ para os indicadores consolidados
 * da data.
 *
 * Regras de prioridade para atribuição da presença válida:
 * 1. Grupo designado: Se o membro possui grupo designado ativo e esteve presente nele.
 * 2. Reunião principal: Se esteve presente na reunião principal da unidade.
 * 3. Grupo não designado: Caso tenha participado somente de grupo(s) sem pertencer à designação.
 *
 * Visitantes: Não possuem assignedGroupId e são somados por sessão sem deduplicação nominal.
 */
export function calculateConsolidatedAttendanceForDate(
  paramsOrDate: CalculateConsolidatedAttendanceParams | string,
  unitIdParam?: string,
  sessionsParam?: readonly AttendanceSession[],
  recordsParam?:
    | readonly AttendanceRecord[]
    | ((sessionId: string) => readonly AttendanceRecord[]),
  membersParam?: readonly Member[],
  groupsParam?: readonly UnitGroup[]
): ConsolidatedDateResult {
  let date: string;
  let unitId: string;
  let sessions: readonly AttendanceSession[];
  let records:
    | readonly AttendanceRecord[]
    | ((sessionId: string) => readonly AttendanceRecord[]);
  let members: readonly Member[];
  let groups: readonly UnitGroup[];

  if (typeof paramsOrDate === 'string') {
    date = paramsOrDate;
    unitId = unitIdParam!;
    sessions = sessionsParam || [];
    records = recordsParam || [];
    members = membersParam || [];
    groups = groupsParam || [];
  } else {
    date = paramsOrDate.date;
    unitId = paramsOrDate.unitId;
    sessions = paramsOrDate.sessions;
    records = paramsOrDate.records;
    members = paramsOrDate.members;
    groups = paramsOrDate.groups || [];
  }

  // 1. Filtrar sessões da unidade para a data específica
  const sessionsForDate = sessions.filter(
    (s) => s.unitId === unitId && s.sessionDate === date
  );
  const completedSessions = sessionsForDate.filter(isCompleted);

  // 2. Identificar grupos ativos para validação de designação
  const activeGroupIds = new Set(
    groups
      .filter(
        (g) =>
          (g.status === 'active' || (g as any).active === true) &&
          (g.responsibleUnitId === unitId || (g as any).unitId === unitId)
      )
      .map((g) => g.id)
  );

  // Mapa de nomes de grupos para o breakdown
  const groupNameMap = new Map<string, string>();
  groups.forEach((g) => groupNameMap.set(g.id, g.name));

  // 3. Helper para resolver AttendanceRecords de uma sessão
  const getRecordsForSession = (sessionId: string): readonly AttendanceRecord[] => {
    if (typeof records === 'function') {
      return records(sessionId);
    }
    return (records as AttendanceRecord[]).filter((r) => r.sessionId === sessionId);
  };

  // 4. Mapear sessões completadas e seus registros para acesso rápido
  const sessionData = completedSessions.map((session) => {
    const sessionRecords = getRecordsForSession(session.id);
    const visitorIds = new Set(session.identifiedVisitorIds);
    const presentMemberIds = new Set(
      sessionRecords.filter((r) => r.present && !visitorIds.has(r.memberId)).map((r) => r.memberId)
    );
    const normGroupId = normalizeGroupId(session.groupId);

    return {
      session,
      isMainMeeting: !normGroupId,
      groupId: normGroupId,
      presentMemberIds,
    };
  });

  const memberPresenceMap: Record<string, ConsolidatedMemberPresence> = {};
  const uniquePresentMemberIds: string[] = [];

  let mainMeetingCount = 0;
  let mainMeetingSessionId: string | undefined;

  const groupCounts: Record<
    string,
    { count: number; sessionId?: string; groupName?: string }
  > = {};

  // Inicializar grupos no breakdown caso existam sessões de grupo completadas
  sessionData.forEach(({ session, isMainMeeting, groupId }) => {
    if (isMainMeeting) {
      mainMeetingSessionId = session.id;
    } else if (groupId) {
      if (!groupCounts[groupId]) {
        groupCounts[groupId] = {
          count: 0,
          sessionId: session.id,
          groupName: groupNameMap.get(groupId),
        };
      }
    }
  });

  // 5. Avaliar a presença consolidada de cada membro da unidade
  // Consideramos todos os membros cadastrados na unidade + qualquer membro nominal presente nas sessões
  const relevantMembersMap = new Map<string, Member>();
  members
    .filter((m) => m.unitId === unitId)
    .forEach((m) => relevantMembersMap.set(m.id, m));

  // Adicionar membros que possam estar em snapshots de sessão caso não estejam em members
  sessionData.forEach(({ session }) => {
    const sessionRecords = getRecordsForSession(session.id);
    sessionRecords.forEach((r) => {
      if (!relevantMembersMap.has(r.memberId)) {
        relevantMembersMap.set(r.memberId, {
          id: r.memberId,
          unitId,
          fullName: r.memberNameSnapshot || `Membro ${r.memberId}`,
          gender: r.memberGenderSnapshot || 'M',
          participatesInAttendance: true,
          createdAt: '',
          updatedAt: '',
        });
      }
    });
  });

  const memberList = Array.from(relevantMembersMap.values());

  for (const member of memberList) {
    const participations: MemberSessionAttendanceDetail[] = [];

    // Coletar presença em cada sessão completada do domingo
    for (const { session, isMainMeeting, groupId, presentMemberIds } of sessionData) {
      const isPresent = presentMemberIds.has(member.id);
      participations.push({
        sessionId: session.id,
        groupId,
        isMainMeeting,
        present: isPresent,
        isRegisteredPresent: isPresent,
        isAttributed: false,
        isCountedInConsolidation: false,
      });
    }

    const presentParticipations = participations.filter((p) => p.present);

    if (presentParticipations.length === 0) {
      // Ausente em todas as sessões
      memberPresenceMap[member.id] = {
        memberId: member.id,
        memberName: member.fullName,
        assignedGroupId: member.assignedGroupId,
        present: false,
        isConsolidatedPresent: false,
        attributionReason: 'absent',
        participations,
        totalRegisteredPresences: 0,
        hasDuplicatePresence: false,
      };
      continue;
    }

    // O membro esteve presente em pelo menos uma reunião do domingo
    let selectedParticipation: MemberSessionAttendanceDetail;
    let attributionReason: AttributionReason;

    if (presentParticipations.length === 1) {
      // Presença em uma única sessão
      selectedParticipation = presentParticipations[0];
      if (completedSessions.length === 1) {
        attributionReason = 'single_session';
      } else if (selectedParticipation.isMainMeeting) {
        attributionReason = 'main_meeting';
      } else if (
        member.assignedGroupId &&
        selectedParticipation.groupId === member.assignedGroupId
      ) {
        attributionReason = 'assigned_group';
      } else {
        attributionReason = 'unassigned_group';
      }
    } else {
      // Múltiplas presenças no mesmo domingo — aplicar regras de prioridade:
      // Regra 1: Membro designado para grupo -> se presente na ala e no grupo, Grupo recebe prioridade
      const assignedGroupParticipation = member.assignedGroupId
        ? presentParticipations.find(
            (p) =>
              p.groupId === member.assignedGroupId &&
              // Se grupos forem fornecidos, validar status ativo
              (groups.length === 0 || activeGroupIds.has(member.assignedGroupId!))
          )
        : undefined;

      if (assignedGroupParticipation) {
        selectedParticipation = assignedGroupParticipation;
        attributionReason = 'assigned_group';
      } else {
        // Regra 2: Membro não designado -> se presente na ala e grupo, Ala recebe prioridade
        const mainParticipation = presentParticipations.find((p) => p.isMainMeeting);

        if (mainParticipation) {
          selectedParticipation = mainParticipation;
          attributionReason = 'main_meeting';
        } else {
          // Prioridade 3: Grupo não designado (quando participou apenas de grupos não designados)
          selectedParticipation = presentParticipations[0];
          attributionReason = 'unassigned_group';
        }
      }
    }

    // Marcar explicitamente na lista de participações qual presença foi contabilizada
    participations.forEach((p) => {
      const isSelected = p.sessionId === selectedParticipation.sessionId;
      p.isAttributed = isSelected;
      p.isCountedInConsolidation = isSelected;
    });

    memberPresenceMap[member.id] = {
      memberId: member.id,
      memberName: member.fullName,
      assignedGroupId: member.assignedGroupId,
      present: true,
      isConsolidatedPresent: true,
      selectedSessionId: selectedParticipation.sessionId,
      attributedSessionId: selectedParticipation.sessionId,
      selectedGroupId: selectedParticipation.groupId,
      attributedGroupId: selectedParticipation.groupId,
      isMainMeeting: selectedParticipation.isMainMeeting,
      attributionReason,
      participations,
      totalRegisteredPresences: presentParticipations.length,
      hasDuplicatePresence: presentParticipations.length > 1,
    };

    // Apenas membros nominais da unidade (não amigos da igreja identificados) contam no nominal
    if (!member.isFriendOfChurch) {
      uniquePresentMemberIds.push(member.id);

      if (selectedParticipation.isMainMeeting) {
        mainMeetingCount++;
      } else if (selectedParticipation.groupId) {
        if (!groupCounts[selectedParticipation.groupId]) {
          groupCounts[selectedParticipation.groupId] = {
            count: 0,
            sessionId: selectedParticipation.sessionId,
            groupName: groupNameMap.get(selectedParticipation.groupId),
          };
        }
        groupCounts[selectedParticipation.groupId].count++;
      }
    }
  }

  // 6. Totais e agregados (inclui fallback de contagem numérica em sessões sem lista nominal)
  const totalNominalPresent = uniquePresentMemberIds.length;
  let numericOnlyTotal = 0;
  for (const s of completedSessions) {
    const recs = getRecordsForSession(s.id);
    const sessionNominal = recs.filter(
      (r) => r.present && !relevantMembersMap.get(r.memberId)?.isFriendOfChurch
    ).length;
    numericOnlyTotal += getNumericOnlyPhysicalFallback(s, recs, sessionNominal);
  }
  const totalVisitors = completedSessions.reduce(
    (acc, s) => acc + (s.visitorsCount || 0),
    0
  );
  const totalOnline = completedSessions.reduce(
    (acc, s) => acc + (s.onlineCount || 0),
    0
  );
  const totalPhysicalPresent = totalNominalPresent + numericOnlyTotal + totalVisitors;
  const totalParticipation = totalPhysicalPresent + totalOnline;
  const isStakeConference = completedSessions.some(isStakeConferenceSession);

  return {
    date,
    unitId,
    sessions: sessionsForDate,
    completedSessions,
    members: memberPresenceMap,
    uniquePresentMemberIds,
    totalNominalPresent,
    totalVisitors,
    totalOnline,
    totalPhysicalPresent,
    totalParticipation,
    numericOnlyTotal,
    isStakeConference,
    breakdown: {
      mainMeeting: {
        count: mainMeetingCount,
        sessionId: mainMeetingSessionId,
      },
      groups: groupCounts,
    },
  };
}

/**
 * Alias de conveniência que retorna o resumo consolidado de presenças de uma unidade em uma data.
 */
export const calculateUniqueAttendanceForDate = calculateConsolidatedAttendanceForDate;

/**
 * Retorna os resultados consolidados de presença para todas as datas de domingo do período fornecido.
 * Ordena as datas cronologicamente.
 */
export function getConsolidatedPeriodResults(
  periodSessions: AttendanceSession[],
  unitId: string,
  allSessions: AttendanceSession[],
  getRecordsForSession: (sessionId: string) => AttendanceRecord[],
  members: Member[],
  groups: UnitGroup[] = []
): ConsolidatedDateResult[] {
  const completed = getCompletedSessions(periodSessions);
  if (completed.length === 0) return [];

  // Extrair datas únicas de domingos com reuniões concluídas
  const uniqueDates = Array.from(new Set(completed.map((s) => s.sessionDate)))
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b));

  return uniqueDates.map((date) =>
    calculateConsolidatedAttendanceForDate(
      date,
      unitId,
      allSessions,
      getRecordsForSession,
      members,
      groups
    )
  );
}

export interface MeetingBreakdownItem {
  id: string;
  name: string;
  isMainMeeting: boolean;
  meetingsCount: number;
  averageAttendance: number;
  averageNominal: number;
  totalNominalRecords: number;
  uniqueParticipants: number;
}

/**
 * Calcula o detalhamento por reunião (Ala vs Grupos) para o período.
 * Retorna vazio se a unidade não possui grupos vinculados.
 */
export function calculateMeetingBreakdown(
  periodSessions: AttendanceSession[],
  getRecordsForSession: (sessionId: string) => AttendanceRecord[],
  members: Member[],
  groups: UnitGroup[] = [],
  unitName = 'Sede da Unidade'
): MeetingBreakdownItem[] {
  // Se a unidade não possui grupos cadastrados e não há sessões com groupId, não gera breakdown
  const hasGroupSessions = periodSessions.some((s) => Boolean(s.groupId));
  if (groups.length === 0 && !hasGroupSessions) {
    return [];
  }

  const completed = getCompletedSessions(periodSessions);
  if (completed.length === 0) {
    return [];
  }
  const friendIdsSet = new Set(
    members.filter((m) => m.isFriendOfChurch).map((m) => m.id)
  );

  const items: MeetingBreakdownItem[] = [];

  // 1. Reunião Principal (Ala): apenas sessões sem groupId válido (não confunde groupId legado com Sede)
  const mainSessions = completed.filter((s) => !normalizeGroupId(s.groupId));
  if (mainSessions.length > 0 || groups.some((g) => g.status === 'active')) {
    let mainNominalSum = 0;
    let mainTotalSum = 0;
    const mainUniqueMembers = new Set<string>();

    for (const session of mainSessions) {
      const records = getRecordsForSession(session.id);
      const sessionVisitors = new Set(session.identifiedVisitorIds || []);
      let sessionNominal = 0;
      for (const r of records) {
        if (r.present && !friendIdsSet.has(r.memberId) && !sessionVisitors.has(r.memberId)) {
          sessionNominal++;
          mainUniqueMembers.add(r.memberId);
        }
      }
      const numericFallback = getNumericOnlyPhysicalFallback(session, records, sessionNominal);
      const physicalBase = numericFallback > 0 ? numericFallback : sessionNominal;
      mainNominalSum += sessionNominal;
      const totalSession =
        physicalBase + (session.visitorsCount || 0) + (session.onlineCount || 0);
      mainTotalSum += totalSession;
    }

    items.push({
      id: 'main',
      name: unitName,
      isMainMeeting: true,
      meetingsCount: mainSessions.length,
      averageAttendance:
        mainSessions.length > 0 ? Math.round(mainTotalSum / mainSessions.length) : 0,
      averageNominal:
        mainSessions.length > 0 ? Math.round(mainNominalSum / mainSessions.length) : 0,
      totalNominalRecords: mainNominalSum,
      uniqueParticipants: mainUniqueMembers.size,
    });
  }

  // 2. Cada Grupo Vinculado (ativos ou inativos que possuem sessões no período)
  const groupMap = new Map<string, { id: string; name: string; status?: string }>();
  groups.forEach((g) => groupMap.set(g.id, { id: g.id, name: g.name, status: g.status }));
  completed.forEach((s) => {
    const normalizedGid = normalizeGroupId(s.groupId);
    if (normalizedGid && !groupMap.has(normalizedGid)) {
      groupMap.set(normalizedGid, { id: normalizedGid, name: `Grupo ${normalizedGid}`, status: 'active' });
    }
  });

  for (const group of groupMap.values()) {
    const groupSessions = completed.filter((s) => normalizeGroupId(s.groupId) === group.id);
    if (group.status === 'inactive' && groupSessions.length === 0) {
      continue;
    }
    let groupNominalSum = 0;
    let groupTotalSum = 0;
    const groupUniqueMembers = new Set<string>();

    for (const session of groupSessions) {
      const records = getRecordsForSession(session.id);
      const sessionVisitors = new Set(session.identifiedVisitorIds || []);
      let sessionNominal = 0;
      for (const r of records) {
        if (r.present && !friendIdsSet.has(r.memberId) && !sessionVisitors.has(r.memberId)) {
          sessionNominal++;
          groupUniqueMembers.add(r.memberId);
        }
      }
      const numericFallback = getNumericOnlyPhysicalFallback(session, records, sessionNominal);
      const physicalBase = numericFallback > 0 ? numericFallback : sessionNominal;
      groupNominalSum += sessionNominal;
      const totalSession =
        physicalBase + (session.visitorsCount || 0) + (session.onlineCount || 0);
      groupTotalSum += totalSession;
    }

    items.push({
      id: group.id,
      name: group.name,
      isMainMeeting: false,
      meetingsCount: groupSessions.length,
      averageAttendance:
        groupSessions.length > 0 ? Math.round(groupTotalSum / groupSessions.length) : 0,
      averageNominal:
        groupSessions.length > 0 ? Math.round(groupNominalSum / groupSessions.length) : 0,
      totalNominalRecords: groupNominalSum,
      uniqueParticipants: groupUniqueMembers.size,
    });
  }

  return items;
}

/**
 * Registro nominal de atribuição de presença.
 * Permite identificar simultaneamente:
 * 1. Presença registrada (no AttendanceRecord desta reunião)
 * 2. Presença contabilizada na consolidação (se esta reunião foi a selecionada pela regra de prioridade)
 *
 * Regras:
 * - Membro designado para grupo: se presente na ala e no grupo -> Grupo recebe prioridade.
 * - Membro não designado: se presente na ala e grupo -> Ala recebe prioridade.
 * - Registros originais e históricos de AttendanceRecord NÃO são modificados nem apagados.
 */
export interface NominalAttributionRecord {
  recordId?: string;
  memberId: string;
  memberName: string;
  sessionId: string;
  sessionDate: string;
  groupId?: string;
  isMainMeeting: boolean;
  assignedGroupId?: string;
  /** Presença registrada no AttendanceRecord da sessão */
  isRegisteredPresent: boolean;
  /** Presença contabilizada nos indicadores consolidados da unidade */
  isCountedInConsolidation: boolean;
  /** Motivo da atribuição segundo as regras de prioridade dominical */
  attributionReason: AttributionReason;
  /** ID da sessão onde a presença dominical foi contabilizada */
  attributedSessionId?: string;
  /** ID do grupo onde a presença dominical foi contabilizada (ou undefined se na reunião principal) */
  attributedGroupId?: string;
}

/**
 * Retorna a atribuição nominal detalhada para cada registro de uma sessão,
 * cruzando a presença registrada no AttendanceRecord com a presença contabilizada na consolidação dominical.
 */
export function getSessionNominalAttributions(
  sessionId: string,
  unitId: string,
  sessions: readonly AttendanceSession[],
  records:
    | readonly AttendanceRecord[]
    | ((sessionId: string) => readonly AttendanceRecord[]),
  members: readonly Member[],
  groups?: readonly UnitGroup[]
): NominalAttributionRecord[] {
  const session = sessions.find((s) => s.id === sessionId);
  if (!session) return [];

  const consolidated = calculateConsolidatedAttendanceForDate({
    date: session.sessionDate,
    unitId,
    sessions,
    records,
    members,
    groups,
  });

  const getRecords =
    typeof records === 'function'
      ? records
      : (sId: string) => (records as AttendanceRecord[]).filter((r) => r.sessionId === sId);

  const sessionRecords = getRecords(session.id);
  const memberMap = new Map(members.map((m) => [m.id, m]));

  return sessionRecords.map((record) => {
    const presence = consolidated.members[record.memberId];
    const member = memberMap.get(record.memberId);
    const isRegisteredPresent = Boolean(record.present);
    const isCountedInConsolidation = Boolean(
      isRegisteredPresent && presence?.selectedSessionId === session.id
    );

    return {
      recordId: record.id,
      memberId: record.memberId,
      memberName: record.memberNameSnapshot || member?.fullName || `Membro ${record.memberId}`,
      sessionId: session.id,
      sessionDate: session.sessionDate,
      groupId: normalizeGroupId(session.groupId),
      isMainMeeting: !session.groupId,
      assignedGroupId: member?.assignedGroupId,
      isRegisteredPresent,
      isCountedInConsolidation,
      attributionReason: isRegisteredPresent
        ? (presence?.attributionReason || 'single_session')
        : 'absent',
      attributedSessionId: presence?.selectedSessionId,
      attributedGroupId: presence?.selectedGroupId,
    };
  });
}

/**
 * Retorna a atribuição nominal de um membro específico em uma sessão.
 */
export function getMemberNominalAttribution(
  memberId: string,
  sessionId: string,
  unitId: string,
  sessions: readonly AttendanceSession[],
  records:
    | readonly AttendanceRecord[]
    | ((sessionId: string) => readonly AttendanceRecord[]),
  members: readonly Member[],
  groups?: readonly UnitGroup[]
): NominalAttributionRecord | undefined {
  const attributions = getSessionNominalAttributions(
    sessionId,
    unitId,
    sessions,
    records,
    members,
    groups
  );
  return attributions.find((a) => a.memberId === memberId);
}

// ============================================================================
// CAMADA DE AVISO DE SOBREPOSIÇÃO (EXPERIÊNCIA PÓS-LANÇAMENTO)
// ============================================================================

export interface OverlapMemberDetail {
  memberId: string;
  memberName: string;
  assignedGroupId?: string;
  attributedMeetingName: string;
  attributedSessionId: string;
  attributedGroupId?: string;
}

export interface AttendanceOverlapNotice {
  hasOverlap: boolean;
  count: number;
  previousMeetingName?: string;
  overlappingMembers: OverlapMemberDetail[];
}

export interface GetAttendanceOverlapNoticeParams {
  unitId: string;
  date: string;
  currentSession: AttendanceSession;
  presentMemberIds: readonly string[] | ReadonlySet<string>;
  sessions?: readonly AttendanceSession[];
  records?:
    | readonly AttendanceRecord[]
    | ((sessionId: string) => readonly AttendanceRecord[]);
  members?: readonly Member[];
  groups?: readonly UnitGroup[];
  unitName?: string;
}

/**
 * Verifica se membros presentes na sessão atual já participaram de outra
 * reunião da mesma unidade no mesmo domingo, aplicando a regra de consolidação
 * de presença para retornar somente aqueles cuja presença nesta sessão NÃO
 * será a presença consolidada (ou seja, presença atribuída a outra reunião prioritária).
 */
export function getAttendanceOverlapNotice(
  paramsOrUnitId: GetAttendanceOverlapNoticeParams | string,
  dateArg?: string,
  currentSessionArg?: AttendanceSession,
  presentMemberIdsArg?: readonly string[] | ReadonlySet<string>,
  sessionsArg?: readonly AttendanceSession[],
  recordsArg?:
    | readonly AttendanceRecord[]
    | ((sessionId: string) => readonly AttendanceRecord[]),
  membersArg?: readonly Member[],
  groupsArg?: readonly UnitGroup[],
  unitNameArg?: string
): AttendanceOverlapNotice {
  let params: GetAttendanceOverlapNoticeParams;

  if (typeof paramsOrUnitId === 'object' && paramsOrUnitId !== null) {
    params = paramsOrUnitId;
  } else {
    params = {
      unitId: paramsOrUnitId,
      date: dateArg!,
      currentSession: currentSessionArg!,
      presentMemberIds: presentMemberIdsArg!,
      sessions: sessionsArg,
      records: recordsArg,
      members: membersArg,
      groups: groupsArg,
      unitName: unitNameArg,
    };
  }

  const {
    unitId,
    date,
    currentSession,
    presentMemberIds,
    sessions = [],
    records = [],
    members = [],
    groups = [],
    unitName,
  } = params;

  const presentSet = new Set(
    Array.isArray(presentMemberIds)
      ? presentMemberIds
      : Array.from(presentMemberIds || [])
  );

  if (presentSet.size === 0) {
    return {
      hasOverlap: false,
      count: 0,
      overlappingMembers: [],
    };
  }

  // 1. Identificar grupos encerrados para não considerá-los como reunião ativa
  const closedGroupIds = new Set(
    groups
      .filter((g) => (g.status as string) === 'closed' || g.status === 'inactive' || (g as any).active === false)
      .map((g) => g.id)
  );

  const groupNameMap = new Map<string, string>();
  groups.forEach((g) => groupNameMap.set(g.id, g.name));

  // 2. Buscar outras sessões completadas do mesmo domingo na mesma unidade
  const sessionsForDate = sessions.filter(
    (s) => s.unitId === unitId && s.sessionDate === date
  );

  const otherCompletedSessions = sessionsForDate.filter(
    (s) =>
      s.id !== currentSession.id &&
      (s.status === 'completed' || isCompleted(s)) &&
      (!s.groupId || !closedGroupIds.has(s.groupId))
  );

  // Se não existem outras reuniões ativas neste domingo, não há sobreposição
  if (otherCompletedSessions.length === 0) {
    return {
      hasOverlap: false,
      count: 0,
      overlappingMembers: [],
    };
  }

  // 3. Resolver registros das sessões para alimentar o cálculo consolidado
  const getRecords = (sessionId: string): readonly AttendanceRecord[] => {
    if (sessionId === currentSession.id) {
      if (typeof records === 'function') {
        const r = records(sessionId);
        if (r && r.length > 0) return r;
      } else if (Array.isArray(records) && records.length > 0) {
        const r = records.filter((rec) => rec.sessionId === sessionId);
        if (r.length > 0) return r;
      }
      return Array.from(presentSet).map(
        (mId) =>
          ({
            id: `temp_${sessionId}_${mId}`,
            sessionId,
            memberId: mId,
            present: true,
          } as AttendanceRecord)
      );
    }

    if (typeof records === 'function') {
      return records(sessionId);
    }
    return (records as AttendanceRecord[]).filter((r) => r.sessionId === sessionId);
  };

  // 4. Executar consolidação oficial para este domingo incluindo a sessão atual e as outras reuniões
  const effectiveSessions = [
    currentSession,
    ...otherCompletedSessions.filter((s) => s.id !== currentSession.id),
  ];

  const consolidated = calculateConsolidatedAttendanceForDate({
    date,
    unitId,
    sessions: effectiveSessions,
    records: getRecords,
    members,
    groups,
  });

  const memberMap = new Map(members.map((m) => [m.id, m]));
  const overlappingMembers: OverlapMemberDetail[] = [];

  // 5. Filtrar os membros presentes nesta chamada cuja presença atual NÃO será a presença consolidada
  for (const memberId of presentSet) {
    const presence = consolidated.members[memberId];
    if (!presence || !presence.present) continue;

    // Verificar se participou de outra reunião além da atual
    const attendedOther = presence.participations.some(
      (p) => p.sessionId !== currentSession.id && p.present
    );
    if (!attendedOther) {
      // Participou somente desta reunião -> Não há sobreposição
      continue;
    }

    // Regra fundamental: Retornar somente os membros cuja presença atual NÃO será a consolidada
    if (presence.selectedSessionId && presence.selectedSessionId !== currentSession.id) {
      const attributedSession = effectiveSessions.find(
        (s) => s.id === presence.selectedSessionId
      );
      let attributedMeetingName = 'Reunião Anterior';

      if (attributedSession?.groupId) {
        attributedMeetingName =
          groupNameMap.get(attributedSession.groupId) || 'Grupo Vinculado';
      } else {
        attributedMeetingName = unitName || 'Ala Barreiro';
      }

      const member = memberMap.get(memberId);
      overlappingMembers.push({
        memberId,
        memberName:
          presence.memberName || member?.fullName || `Membro ${memberId}`,
        assignedGroupId: presence.assignedGroupId || member?.assignedGroupId,
        attributedMeetingName,
        attributedSessionId: presence.selectedSessionId,
        attributedGroupId: presence.selectedGroupId,
      });
    }
  }

  const distinctMeetingNames = Array.from(
    new Set(overlappingMembers.map((m) => m.attributedMeetingName))
  );
  const previousMeetingName =
    distinctMeetingNames.length === 1 ? distinctMeetingNames[0] : undefined;

  return {
    hasOverlap: overlappingMembers.length > 0,
    count: overlappingMembers.length,
    previousMeetingName,
    overlappingMembers,
  };
}



