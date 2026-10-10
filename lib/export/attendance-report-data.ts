import { db } from "@/lib/storage";
import { AttendanceSession, Member, AttendanceRecord, AttendanceGroup } from "@/lib/types";
import { 
  getTotalParticipationCount, 
  getPhysicalPresentCount, 
  calculateManualComparison, 
  isCompleted, 
  getCompletedSessions 
} from "@/lib/analytics/core";
import { calculateMemberStatusAtDate } from "@/lib/analytics/member-status";
import { resolveAttendanceGroupFromSnapshot } from "@/lib/utils";
import { calculateRetentionAlerts } from "@/lib/services/retention";
import { calculateObservedMeetingReturnsForSession } from "@/lib/analytics/member-attendance";

export interface ReportMeetingData {
  id: string;
  unitId: string;
  date: string;
  status: string;
}

export interface ReportParticipation {
  total: number;
  membersPresent: number;
  visitors: number;
  online: number;
  membersAbsent: number;
  rosterSize: number;
  rosterPresenceRate: number | null;
}

export interface ReportTrendMeeting {
  id: string;
  date: string;
  total: number;
  membersPresent: number;
  visitors: number;
  online: number;
}

export interface ReportTrend {
  history: ReportTrendMeeting[];
  previousMeetingTotal: number | null;
  differenceVsPrevious: number | null;
  averagePrevious4: number | null;
  averagePreviousCount: number | null;
}

export interface ReportOrgBreakdown {
  organization: string;
  rosterCount: number;
  presentCount: number;
}

export interface ReportMovement {
  presentBoth: number;
  presentPreviousOnly: number;
  presentCurrentOnly: number;
  addedToRoster: number;
  removedFromRoster: number;
  comparableRosterCount: number;
}

export interface FollowUpPerson {
  id: string;
  name: string;
  organization: string;
  context: string;
  lastPresence?: string | null;
  phone?: string;
}

export interface ReportFollowUp {
  noRecentPresence: FollowUpPerson[];
  dropRecent: FollowUpPerson[];
  returnedThisMeeting: FollowUpPerson[];
}

export interface ReportNewMembers {
  inRoster: number;
  present: number;
  people: { id: string; name: string; organization: string; phone: string }[];
}

export interface ReportFriends {
  presentCount: number;
  people: { id: string; name: string; organization: string; phone: string; howMet: string }[];
}

export interface ReportManualComparison {
  physicalNominalCount: number;
  manualCount: number;
  difference: number;
  differencePercentage: number;
}

export interface ReportNominalPerson {
  id: string;
  name: string;
  organization: string;
  present: boolean;
  phone: string;
}

export interface ReportNominalList {
  members: ReportNominalPerson[];
  friendsOfChurch: ReportFriends['people'];
}

export interface ReportDataQuality {
  undefinedOrganizationCount: number;
  rosterCount: number;
  completedSessionsAnalyzed: number;
}

export interface AttendanceReportData {
  meeting: ReportMeetingData;
  participation: ReportParticipation;
  recentTrend: ReportTrend;
  organizationBreakdown: ReportOrgBreakdown[];
  movement: ReportMovement | null;
  followUp: ReportFollowUp;
  newMembers: ReportNewMembers;
  friendsOfChurch: ReportFriends;
  manualComparison: ReportManualComparison | null;
  notes: string;
  nominalList: ReportNominalList;
  dataQuality: ReportDataQuality;
}

export function buildAttendanceReportData(sessionId: string, unitId: string): AttendanceReportData | null {
  const session = db.getSessionForUnit(sessionId, unitId);
  if (!session) return null;

  const records = db.getRecordsForSession(sessionId);
  const allUnitMembers = db.getMembersForUnitAtDate(unitId, session.sessionDate);
  // Relatório de uma reunião específica: mantém o histórico no mesmo escopo
  // (reunião principal ou o grupo selecionado).
  const allSessions = session.groupId
    ? db.getGroupSessions(session.groupId)
    : db.getSessions(unitId);

  // Performance enhancement
  const memberById = new Map<string, Member>();
  allUnitMembers.forEach(m => memberById.set(m.id, m));
  records.forEach(r => {
    if (!memberById.has(r.memberId)) {
      const m = db.getMember(r.memberId);
      if (m) memberById.set(m.id, m);
    }
  });

  const completedSessions = getCompletedSessions(allSessions);
  const allSessionsUpToNow = completedSessions.filter(s => new Date(s.sessionDate) <= new Date(session.sessionDate));
  allSessionsUpToNow.sort((a, b) => new Date(a.sessionDate).getTime() - new Date(b.sessionDate).getTime());

  // 1. Meeting Data
  const meeting: ReportMeetingData = {
    id: session.id,
    unitId: session.unitId,
    date: session.sessionDate,
    status: session.status || 'completed'
  };

  // 2. Participation
  const membersPresent = records.filter(r => r.present).length;
  const visitors = session.visitorsCount || 0;
  const online = session.onlineCount || 0;
  const rosterSize = records.length;
  const membersAbsent = rosterSize - membersPresent;
  const total = getTotalParticipationCount(session, records, allUnitMembers);

  const rosterPresenceRate = rosterSize > 0 ? (membersPresent / rosterSize) * 100 : null;

  const participation: ReportParticipation = {
    total,
    membersPresent,
    visitors,
    online,
    membersAbsent,
    rosterSize,
    rosterPresenceRate
  };

  // 3. Trend
  const history: ReportTrendMeeting[] = [];
  const trendSessions = allSessionsUpToNow.slice(Math.max(0, allSessionsUpToNow.length - 6), allSessionsUpToNow.length);
  trendSessions.forEach(s => {
    const sRecs = db.getRecordsForSession(s.id);
    const sMems = sRecs.filter(r => r.present).length;
    history.push({
      id: s.id,
      date: s.sessionDate,
      total: getTotalParticipationCount(s, sRecs, allUnitMembers),
      membersPresent: sMems,
      visitors: s.visitorsCount || 0,
      online: s.onlineCount || 0
    });
  });

  const currentIndex = allSessionsUpToNow.findIndex(s => s.id === session.id);
  const prevMeeting = currentIndex > 0 ? allSessionsUpToNow[currentIndex - 1] : null;

  let previousMeetingTotal = null;
  let differenceVsPrevious = null;
  let averagePrevious4 = null;
  let averagePreviousCount = null;

  if (prevMeeting) {
    const pRecs = db.getRecordsForSession(prevMeeting.id);
    previousMeetingTotal = getTotalParticipationCount(prevMeeting, pRecs, allUnitMembers);
    differenceVsPrevious = total - previousMeetingTotal;

    const prevSessionsToAverage = allSessionsUpToNow.slice(Math.max(0, currentIndex - 4), currentIndex);
    averagePreviousCount = prevSessionsToAverage.length;
    if (averagePreviousCount > 0) {
      const sum = prevSessionsToAverage.reduce((acc, s) => {
        const sR = db.getRecordsForSession(s.id);
        return acc + getTotalParticipationCount(s, sR, allUnitMembers);
      }, 0);
      averagePrevious4 = Math.round(sum / averagePreviousCount);
    }
  }

  const recentTrend: ReportTrend = {
    history,
    previousMeetingTotal,
    differenceVsPrevious,
    averagePrevious4,
    averagePreviousCount
  };

  // 4. Org Breakdown & Data Quality
  const orgMap = new Map<string, { roster: number; present: number }>();
  let undefinedOrganizationCount = 0;

  records.forEach((r) => {
    const member = memberById.get(r.memberId);
    const org = resolveAttendanceGroupFromSnapshot(r, member, session.sessionDate);
    
    if (org === 'Não definido') undefinedOrganizationCount++;

    if (!orgMap.has(org)) {
      orgMap.set(org, { roster: 0, present: 0 });
    }
    const stat = orgMap.get(org)!;
    stat.roster++;
    if (r.present) stat.present++;
  });

  const organizationBreakdown: ReportOrgBreakdown[] = [];
  orgMap.forEach((v, k) => {
    organizationBreakdown.push({
      organization: k,
      rosterCount: v.roster,
      presentCount: v.present
    });
  });
  
  const orgOrder = ["Primária", "Moças", "Quóruns do Sacerdócio Aarônico", "Sociedade de Socorro", "Quórum de élderes", "Não definido"];
  organizationBreakdown.sort((a, b) => {
    let ia = orgOrder.indexOf(a.organization);
    let ib = orgOrder.indexOf(b.organization);
    if (ia === -1) ia = 99;
    if (ib === -1) ib = 99;
    if (ia !== ib) return ia - ib;
    return a.organization.localeCompare(b.organization);
  });

  // 5. Movement
  let movement: ReportMovement | null = null;
  if (prevMeeting) {
    const pRecs = db.getRecordsForSession(prevMeeting.id);
    const currPresent = new Set(records.filter(r => r.present).map(r => r.memberId));
    const prevPresent = new Set(pRecs.filter(r => r.present).map(r => r.memberId));
    
    const currIds = new Set(records.map(r => r.memberId));
    const prevIds = new Set(pRecs.map(r => r.memberId));
    
    let presentBoth = 0;
    let presentPreviousOnly = 0;
    let presentCurrentOnly = 0;
    let addedToRoster = 0;
    let removedFromRoster = 0;
    let comparableRosterCount = 0;

    const allRelevantIds = new Set([...Array.from(currIds), ...Array.from(prevIds)]);
    
    allRelevantIds.forEach(id => {
      const inCurr = currIds.has(id);
      const inPrev = prevIds.has(id);
      
      if (inCurr && inPrev) {
        comparableRosterCount++;
        const isC = currPresent.has(id);
        const isP = prevPresent.has(id);
        
        if (isC && isP) presentBoth++;
        else if (isP && !isC) presentPreviousOnly++;
        else if (isC && !isP) presentCurrentOnly++;
      }
      
      if (inCurr && !inPrev) addedToRoster++;
      if (inPrev && !inCurr) removedFromRoster++;
    });
    
    movement = {
      presentBoth,
      presentPreviousOnly,
      presentCurrentOnly,
      addedToRoster,
      removedFromRoster,
      comparableRosterCount
    };
  }

  // 6. Follow Up
  const followUp: ReportFollowUp = {
    noRecentPresence: [],
    dropRecent: [],
    returnedThisMeeting: []
  };

  // 6a. Returned This Meeting (using calculation from member-attendance.ts)
  const allRecordsUpToNow = allSessionsUpToNow.flatMap(s => db.getRecordsForSession(s.id));
  const returns = calculateObservedMeetingReturnsForSession(session, allSessionsUpToNow, allRecordsUpToNow, allUnitMembers);
  returns.forEach(r => {
    const member = memberById.get(r.memberId);
    if (!member) return;
    const org = resolveAttendanceGroupFromSnapshot(records.find(rec => rec.memberId === member.id)!, member, session.sessionDate);
    followUp.returnedThisMeeting.push({
      id: member.id,
      name: r.memberName,
      organization: org,
      context: `Retornou após ${r.priorAbsences} ausências consecutivas`,
      lastPresence: r.priorPresenceDate,
      phone: member.phone || ""
    });
  });

  // 6b. No recent presence and Drop Recent
  const rosterMembers = allUnitMembers.filter(m => records.some(r => r.memberId === m.id));
  const mockedMembers = rosterMembers.map(m => ({ ...m, participatesInAttendance: true }));
  const retentionResults = calculateRetentionAlerts(mockedMembers, allSessionsUpToNow, (sId) => db.getRecordsForSession(sId));
  
  retentionResults.noRecentPresenceMembers.forEach(m => {
    // Only include if they didn't return this meeting
    if (!returns.some(r => r.memberId === m.id)) {
      const rec = records.find(r => r.memberId === m.id);
      const member = memberById.get(m.id);
      if (!member) return;
      followUp.noRecentPresence.push({
        id: member.id,
        name: rec?.memberNameSnapshot || member.fullName,
        organization: resolveAttendanceGroupFromSnapshot(rec || ({} as any), member, session.sessionDate),
        context: `${m.consecutiveAbsences} reuniões elegíveis sem presença`,
        lastPresence: m.lastPresenceDate,
        phone: member.phone || ""
      });
    }
  });

  retentionResults.dropRecentMembers.forEach(m => {
    // Only include if they didn't return this meeting
    if (!returns.some(r => r.memberId === m.id)) {
      const rec = records.find(r => r.memberId === m.id);
      const member = memberById.get(m.id);
      if (!member) return;
      followUp.dropRecent.push({
        id: member.id,
        name: rec?.memberNameSnapshot || member.fullName,
        organization: resolveAttendanceGroupFromSnapshot(rec || ({} as any), member, session.sessionDate),
        context: `${m.antesPresentes}/${m.antesSize} anteriormente • ${m.agoraPresentes}/${m.agoraSize} recentemente`,
        lastPresence: m.lastPresenceDate,
        phone: member.phone || ""
      });
    }
  });

  // 7. New Members
  const newMembers: ReportNewMembers = {
    inRoster: 0,
    present: 0,
    people: []
  };
  records.forEach(r => {
    const member = memberById.get(r.memberId);
    if (member) {
      if (calculateMemberStatusAtDate(member, session.sessionDate) === 'novo_membro') {
        newMembers.inRoster++;
        if (r.present) newMembers.present++;
        
        const org = resolveAttendanceGroupFromSnapshot(r, member, session.sessionDate);
        newMembers.people.push({
          id: member.id,
          name: r.memberNameSnapshot || member.fullName,
          organization: org,
          phone: member.phone || ""
        });
      }
    }
  });

  // 8. Friends of Church
  const friendsOfChurch: ReportFriends = {
    presentCount: session.identifiedVisitorIds ? session.identifiedVisitorIds.length : 0,
    people: []
  };
  if (session.identifiedVisitorIds) {
    session.identifiedVisitorIds.forEach(vid => {
      const member = memberById.get(vid);
      if (member) {
        friendsOfChurch.people.push({
          id: member.id,
          name: member.fullName,
          organization: member.friendInfo?.responsibleOrg || "",
          phone: member.phone || "",
          howMet: member.friendInfo?.howMet || ""
        });
      }
    });
  }

  // 8b. Manual Comparison
  const manualComp = calculateManualComparison(session, records, allUnitMembers);
  let manualComparison: ReportManualComparison | null = null;
  if (manualComp && typeof manualComp.manualCount === 'number') {
    manualComparison = {
      physicalNominalCount: manualComp.physicalCount,
      manualCount: manualComp.manualCount,
      difference: manualComp.differencePeople,
      differencePercentage: manualComp.differencePercent
    };
  }

  // 9. Notes
  const notes = session.notes || "";

  // 10. Nominal List
  const nominalList: ReportNominalList = {
    members: [],
    friendsOfChurch: []
  };
  records.forEach(r => {
    const member = memberById.get(r.memberId);
    const org = resolveAttendanceGroupFromSnapshot(r, member, session.sessionDate);
    nominalList.members.push({
      id: r.memberId,
      name: r.memberNameSnapshot || (member ? member.fullName : ""),
      organization: org,
      present: r.present,
      phone: member?.phone || ""
    });
  });
  nominalList.friendsOfChurch = [...friendsOfChurch.people];

  const dataQuality: ReportDataQuality = {
    undefinedOrganizationCount,
    rosterCount: rosterSize,
    completedSessionsAnalyzed: allSessionsUpToNow.length
  };

  return {
    meeting,
    participation,
    recentTrend,
    organizationBreakdown,
    movement,
    followUp, // We'll populate this properly right after
    newMembers,
    friendsOfChurch,
    manualComparison,
    notes,
    nominalList,
    dataQuality
  };
}
