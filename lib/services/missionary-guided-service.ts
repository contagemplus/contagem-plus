import {
  Member,
  MissionaryCoordinationAction,
  MissionaryCoordinationMeeting,
  MissionaryGeneralTopics,
  MissionaryMeetingParticipant,
  MissionaryPersonDiscussion,
  Unit,
  User,
} from '../types';
import { db } from '../storage';
import { requireActiveStake } from './stake-organizations';
import {
  canUserEditUnitMissionaryCoordination,
  getUnitMissionaryLeader,
  getUnitMissionarySchedule,
  getUserMissionaryPermissions,
  saveUnitMissionaryWeekStatus,
} from './stake-mission-coordination';
import {
  calculateMemberStatus,
  formatBaptismDate,
  getMemberBaptismDate,
  getMonthsSinceBaptism,
  getNewMemberDurationText,
} from '../analytics/member-status';
import { getUnitMemberAttendanceAnalysis } from '../analytics/member-unit-attendance';
import { generateId } from '../utils/id';

// ==========================================
// OPÇÕES PREDEFINIDAS E PERGUNTAS CONTEXTUAIS
// ==========================================

export const QUICK_ACTION_SUGGESTIONS = [
  'Visita com os missionários',
  'Acompanhar na Reunião Sacramental',
  'Convidar para atividade social/esportiva',
  'Entregar exemplar do Livro de Mórmon',
  'Designar família anfitriã no domingo',
  'Auxiliar nas lições missionárias',
  'Auxiliar no FamilySearch / História da Família',
  'Conversar sobre recomendação para o templo',
  'Verificar entrevista com o bispado',
  'Coordenar apoio com o Quórum de Élderes',
  'Coordenar apoio com a Sociedade de Socorro',
  'Oferecer carona/transporte para as reuniões',
  'Almoço ou jantar no lar de membro',
] as const;

export const QUICK_HOW_SUGGESTIONS = [
  'Visita presencial no lar',
  'Mensagem acolhedora por WhatsApp',
  'Ligação telefônica',
  'Conversa pessoal na capela no domingo',
  'Alinhar no próximo Conselho da Ala',
  'Contato conjunto com missionários de tempo integral',
] as const;

export const QUICK_WHEN_SUGGESTIONS = [
  'Hoje',
  'Até o próximo domingo',
  'Em 1 semana',
  'Em 2 semanas',
  'Neste mês',
] as const;

export interface GuidedEligiblePerson {
  id: string;
  fullName: string;
  category: 'amigo' | 'novo_membro' | 'retornando';
  gender?: 'M' | 'F';
  ageRange?: string;
  baptismDate?: string;
  durationText?: string;
  monthsSinceBaptism?: number;
  phone?: string;
  friendInfo?: Member['friendInfo'];
  attendanceNotes?: string;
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
  returningMembers: GuidedEligiblePerson[];
  pendingActions: MissionaryCoordinationAction[];
  existingDraft?: MissionaryCoordinationMeeting | null;
  leaderPhone?: string;
  cleanLeaderPhone?: string;
  canEdit: boolean;
}

export interface GuidedMeetingSubmitPayload {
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
  }>;
  discussions: MissionaryPersonDiscussion[];
  newActions: Array<Omit<MissionaryCoordinationAction, 'id' | 'stakeId' | 'unitId' | 'createdAt' | 'updatedAt'>>;
  generalTopics: MissionaryGeneralTopics;
}

/**
 * Carrega todos os dados necessários para guiar a reunião de coordenação de uma unidade.
 */
export function getGuidedMeetingData(
  stakeId: string,
  unitId: string,
  meetingId?: string,
  user?: User | null
): GuidedMeetingInitialData {
  requireActiveStake(stakeId);

  const unit = db.getUnit(unitId);
  if (!unit) {
    throw new Error('Unidade não encontrada.');
  }

  const canEdit = user ? canUserEditUnitMissionaryCoordination(user, stakeId, unitId) : true;
  const schedule = getUnitMissionarySchedule(unitId);
  const leader = getUnitMissionaryLeader(unitId);

  const now = new Date();
  const defaultDate = now.toISOString().slice(0, 10);
  const defaultTime = schedule?.time || '19:30';
  const defaultFormat: 'presencial' | 'online' = schedule?.onlineUrl ? 'online' : 'presencial';
  const defaultLocationOrLink = schedule?.onlineUrl || schedule?.location || '';

  const allMembers = db.getMembers(unitId);

  // 1. Participantes sugeridos com base em liderança e chamados
  const suggestedParticipants: MissionaryMeetingParticipant[] = [];
  const addedNames = new Set<string>();

  if (leader?.name) {
    suggestedParticipants.push({
      name: leader.name,
      callingTitle: leader.title || 'Líder da Obra Missionária',
      present: true,
    });
    addedNames.add(leader.name.toLowerCase());
  }

  // Busca chamados da unidade (Presidência do QE, SS, etc.)
  const callings = db.getUnitCallings(unitId);
  const relevantOrgKeywords = ['élderes', 'elderes', 'socorro', 'bispado', 'ramo', 'missionár', 'missionar'];

  for (const c of callings) {
    const org = (c.organization || '').toLowerCase();
    const title = (c.title || '').toLowerCase();
    const isRelevant = relevantOrgKeywords.some(k => org.includes(k) || title.includes(k));

    if (isRelevant && c.memberName && !addedNames.has(c.memberName.toLowerCase())) {
      suggestedParticipants.push({
        memberId: c.memberId,
        name: c.memberName,
        callingTitle: c.title || c.organization,
        present: false,
      });
      addedNames.add(c.memberName.toLowerCase());
    }
  }

  // Adiciona missionários de tempo integral caso não estejam explícitos
  if (!addedNames.has('missionários de tempo integral') && !addedNames.has('missionárias')) {
    suggestedParticipants.push({
      name: 'Missionários de Tempo Integral',
      callingTitle: 'Élderes / Sisters da Unidade',
      present: true,
    });
  }

  // 2. Amigos da Igreja
  const friends: GuidedEligiblePerson[] = allMembers
    .filter(m => m.isFriendOfChurch || calculateMemberStatus(m) === 'amigo_da_igreja')
    .map(m => ({
      id: m.id,
      fullName: m.fullName,
      category: 'amigo' as const,
      gender: m.gender,
      ageRange: m.ageRange,
      phone: m.phone,
      friendInfo: m.friendInfo,
      attendanceNotes: m.friendInfo?.notes || '',
    }))
    .sort((a, b) => a.fullName.localeCompare(b.fullName, 'pt-BR'));

  // 3. Membros Recém-Batizados (< 12 meses)
  const recentConverts: GuidedEligiblePerson[] = allMembers
    .filter(m => !m.isFriendOfChurch && calculateMemberStatus(m) === 'novo_membro')
    .map(m => {
      const bDate = getMemberBaptismDate(m);
      const months = getMonthsSinceBaptism(m) ?? 0;
      return {
        id: m.id,
        fullName: m.fullName,
        category: 'novo_membro' as const,
        gender: m.gender,
        ageRange: m.ageRange,
        baptismDate: bDate ? formatBaptismDate(bDate) || bDate : undefined,
        durationText: getNewMemberDurationText(m) || 'Novo membro',
        monthsSinceBaptism: months,
        phone: m.phone,
      };
    })
    .sort((a, b) => (a.monthsSinceBaptism ?? 99) - (b.monthsSinceBaptism ?? 99));

  // 4. Membros que precisam de acompanhamento (retornando ou em queda)
  let returningMembers: GuidedEligiblePerson[] = [];
  try {
    const analysis = getUnitMemberAttendanceAnalysis(unitId, allMembers);
    const candidateIds = new Set<string>();

    for (const [mId, summary] of analysis.summaries.entries()) {
      if (summary.isReturned || summary.isNoRecentPresence || summary.isDropRecent) {
        candidateIds.add(mId);
      }
    }

    returningMembers = allMembers
      .filter(m => candidateIds.has(m.id) && !m.isFriendOfChurch && calculateMemberStatus(m) !== 'novo_membro')
      .slice(0, 15) // Limita a 15 para foco na reunião
      .map(m => {
        const s = analysis.summaries.get(m.id);
        let note = 'Apoio e acolhimento da unidade';
        if (s?.isReturned) note = 'Retornou recentemente às reuniões';
        else if (s?.isDropRecent) note = 'Queda recente de frequência';
        else if (s?.isNoRecentPresence) note = 'Sem presença nas reuniões recentes';

        return {
          id: m.id,
          fullName: m.fullName,
          category: 'retornando' as const,
          gender: m.gender,
          ageRange: m.ageRange,
          phone: m.phone,
          attendanceNotes: note,
        };
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'pt-BR'));
  } catch (err) {
    console.error('Erro ao analisar membros retornando:', err);
  }

  // 5. Ações pendentes da unidade
  const allActions = db.getMissionaryActions(stakeId, unitId);
  const pendingActions = allActions
    .filter(a => a.status === 'planned' || a.status === 'in_progress' || (a.status as any) === 'nao_realizada')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  // 6. Rascunho existente
  let existingDraft: MissionaryCoordinationMeeting | null = null;
  if (meetingId) {
    const found = db.getMissionaryCoordinationMeeting(meetingId);
    if (found && found.unitId === unitId) {
      existingDraft = found;
    }
  } else {
    // Busca rascunho mais recente não finalizado da unidade
    const unitMeetings = db.getMissionaryCoordinationMeetings(stakeId).filter(m => m.unitId === unitId && m.isDraft);
    if (unitMeetings.length > 0) {
      unitMeetings.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      existingDraft = unitMeetings[0];
    }
  }

  return {
    unit,
    defaultDate,
    defaultTime,
    defaultFormat,
    defaultLocationOrLink,
    suggestedParticipants,
    friends,
    recentConverts,
    returningMembers,
    pendingActions,
    existingDraft,
    leaderPhone: leader?.phone,
    cleanLeaderPhone: leader?.cleanPhone,
    canEdit,
  };
}

/**
 * Salva ou atualiza a reunião guiada (seja como rascunho ou finalizada).
 */
export function saveGuidedMeeting(
  payload: GuidedMeetingSubmitPayload,
  user?: User | null
): MissionaryCoordinationMeeting {
  requireActiveStake(payload.stakeId);

  if (user && !canUserEditUnitMissionaryCoordination(user, payload.stakeId, payload.unitId)) {
    throw new Error('Você não tem permissão para editar reuniões desta unidade.');
  }

  const parts = payload.date.split('-');
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  const day = parseInt(parts[2], 10);

  let weekNumber: 1 | 2 | 3 | 4 = 1;
  if (day <= 7) weekNumber = 1;
  else if (day <= 14) weekNumber = 2;
  else if (day <= 21) weekNumber = 3;
  else weekNumber = 4;

  const meetingId = payload.meetingId || generateId();
  const leader = getUnitMissionaryLeader(payload.unitId);
  const nowIso = new Date().toISOString();

  // 1. Atualiza as ações revisadas no storage
  for (const rev of payload.reviewedActions) {
    const action = db.getMissionaryAction(rev.actionId);
    if (action) {
      action.status = rev.status;
      action.outcome = rev.outcome;
      if (rev.notes) action.notes = rev.notes;
      action.updatedAt = nowIso;
      if (rev.status === 'completed') {
        action.completedAt = nowIso;
      }
      db.saveMissionaryAction(action);
    }
  }

  // 2. Salva as novas ações criadas
  const createdActionIds: string[] = [];
  for (const newAct of payload.newActions) {
    const actionId = generateId();
    const action: MissionaryCoordinationAction = {
      id: actionId,
      stakeId: payload.stakeId,
      unitId: payload.unitId,
      meetingId,
      what: newAct.what,
      who: newAct.who,
      whoId: newAct.whoId,
      how: newAct.how,
      when: newAct.when,
      whoFollowsUp: newAct.whoFollowsUp,
      relatedPersonId: newAct.relatedPersonId,
      relatedPersonName: newAct.relatedPersonName,
      relatedCategory: newAct.relatedCategory,
      status: newAct.status || 'planned',
      outcome: newAct.outcome,
      notes: newAct.notes,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    db.saveMissionaryAction(action);
    createdActionIds.push(actionId);
  }

  // 3. Atualiza ou cria a reunião
  const pendingCount = db.getMissionaryActions(payload.stakeId, payload.unitId).filter(
    a => a.status === 'planned' || a.status === 'in_progress'
  ).length;

  const meeting: MissionaryCoordinationMeeting = {
    id: meetingId,
    stakeId: payload.stakeId,
    unitId: payload.unitId,
    date: payload.date,
    time: payload.time,
    month,
    weekNumber,
    format: payload.format,
    location: payload.location,
    onlineLink: payload.onlineLink,
    leaderId: undefined,
    leaderName: leader?.name,
    notes: payload.notes,
    createdBy: user?.username || 'sistema',
    createdAt: payload.meetingId ? (db.getMissionaryCoordinationMeeting(payload.meetingId)?.createdAt || nowIso) : nowIso,
    updatedAt: nowIso,
    isDraft: Boolean(payload.isDraft),
    participants: payload.participants,
    reviewedActionUpdates: payload.reviewedActions,
    discussions: payload.discussions,
    generalTopics: payload.generalTopics,
    newActionItemIds: createdActionIds,
    summarySnapshot: {
      totalDiscussed: payload.discussions.length,
      actionsPlanned: createdActionIds.length,
      actionsReviewed: payload.reviewedActions.length,
      pendingActionsCount: pendingCount,
    },
  };

  db.saveMissionaryCoordinationMeeting(meeting);

  // Se a reunião foi finalizada (não é rascunho), marca a respectiva semana como realizada
  if (!payload.isDraft) {
    saveUnitMissionaryWeekStatus(payload.stakeId, payload.unitId, year, month, weekNumber, 'completed', user);
  }

  return meeting;
}

/**
 * Retorna as ações pendentes de uma unidade.
 */
export function getPendingMissionaryActions(stakeId: string, unitId: string): MissionaryCoordinationAction[] {
  requireActiveStake(stakeId);
  return db.getMissionaryActions(stakeId, unitId).filter(
    a => a.status === 'planned' || a.status === 'in_progress'
  );
}

export interface MissionaryQualityMetrics {
  totalPlannedActions: number;
  totalCompletedActions: number;
  totalPendingActions: number;
  totalReviewedActions: number;
  achievedOutcomeCount: number;
  needsAdjustmentCount: number;
  unitSupportNeeds: Array<{ unitId: string; unitName: string; need: string; notes?: string }>;
  unitSummaries: Array<{
    unitId: string;
    unitName: string;
    totalMeetingsMonth: number;
    actionsPlanned: number;
    actionsCompleted: number;
    actionsPending: number;
    needsAdjustment: number;
  }>;
}

/**
 * Calcula os indicadores de qualidade e acompanhamento para o Sumo Conselheiro e Líderes.
 * Avalia constância do planejamento, taxa de ações realizadas e necessidades de apoio,
 * sem atribuir notas espirituais a membros.
 */
export function getMissionaryQualityMetrics(
  stakeId: string,
  targetYear?: number,
  targetMonth?: number,
  user?: User | null
): MissionaryQualityMetrics {
  requireActiveStake(stakeId);

  const now = new Date();
  const year = targetYear || now.getFullYear();
  const month = targetMonth || (now.getMonth() + 1);

  const perms = getUserMissionaryPermissions(user || null, stakeId);
  const allUnits = db.getUnitsByStake(stakeId).filter(u => u.active !== false);

  const visibleUnits = perms.canEditAll
    ? allUnits
    : allUnits.filter(u => perms.editableUnitIds.includes(u.id));

  const allActions = db.getMissionaryActions(stakeId);
  const meetings = db.getMissionaryCoordinationMeetings(stakeId).filter(
    m => !m.isDraft && m.month === month && (m.date.startsWith(`${year}-`) || (m as any).year === year)
  );

  let totalPlannedActions = 0;
  let totalCompletedActions = 0;
  let totalPendingActions = 0;
  let totalReviewedActions = 0;
  let achievedOutcomeCount = 0;
  let needsAdjustmentCount = 0;

  const unitSupportNeeds: Array<{ unitId: string; unitName: string; need: string; notes?: string }> = [];
  const unitSummaries: MissionaryQualityMetrics['unitSummaries'] = [];

  for (const unit of visibleUnits) {
    const unitActions = allActions.filter(a => a.unitId === unit.id);
    const unitMeetings = meetings.filter(m => m.unitId === unit.id);

    let uPlanned = 0;
    let uCompleted = 0;
    let uPending = 0;
    let uNeedsAdj = 0;

    for (const a of unitActions) {
      if (a.status === 'completed' || a.status === 'reviewed') {
        uCompleted++;
        totalCompletedActions++;
        if (a.outcome === 'achieved') achievedOutcomeCount++;
        else if (a.outcome === 'needs_follow_up' || a.outcome === 'change_approach') {
          uNeedsAdj++;
          needsAdjustmentCount++;
        }
      } else if (a.status === 'planned' || a.status === 'in_progress') {
        uPending++;
        totalPendingActions++;
      }
      uPlanned++;
      totalPlannedActions++;
    }

    // Coleta necessidades de apoio sinalizadas nas reuniões do mês
    for (const m of unitMeetings) {
      if (m.generalTopics?.stakeSupportNeeded === 'sim') {
        unitSupportNeeds.push({
          unitId: unit.id,
          unitName: unit.name,
          need: 'Apoio ou treinamento solicitado da Estaca',
          notes: m.generalTopics.stakeSupportNeededDetail || m.notes,
        });
      }
    }

    unitSummaries.push({
      unitId: unit.id,
      unitName: unit.name,
      totalMeetingsMonth: unitMeetings.length,
      actionsPlanned: uPlanned,
      actionsCompleted: uCompleted,
      actionsPending: uPending,
      needsAdjustment: uNeedsAdj,
    });
  }

  return {
    totalPlannedActions,
    totalCompletedActions,
    totalPendingActions,
    totalReviewedActions,
    achievedOutcomeCount,
    needsAdjustmentCount,
    unitSupportNeeds,
    unitSummaries,
  };
}
