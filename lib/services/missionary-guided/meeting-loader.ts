import type {
  Member,
  MemberCovenantProgress,
  MissionaryCoordinationAction,
  MissionaryCoordinationMeeting,
  MissionaryMeetingParticipant,
  OneTimeCovenantMilestoneKey,
  User,
} from '../../types';
import { db } from '../../storage';
import { requireActiveStake } from '../stake-organizations';
import {
  canUserEditUnitMissionaryCoordination,
  getUnitMissionaryLeader,
  getUnitMissionarySchedule,
  getUserMissionaryPermissions,
  isMissionaryDraftVisibleToUser,
} from '../stake-mission-coordination';
import {
  calculateMemberStatus,
  formatBaptismDate,
  getMemberBaptismDate,
  getMonthsSinceBaptism,
  getNewMemberDurationText,
  getNewMemberTenureDays,
} from '../../analytics/member-status';
import { getUnitMemberAttendanceAnalysis } from '../../analytics/member-unit-attendance';
import { calculateAge, formatAge, resolveMemberAttendanceGroup } from '../../utils';
import { formatFamilyRoleLabel } from '../families';
import { formatLocalDate } from '../../utils/local-date';
import { computeRecentSacramentWindow } from './recent-attendance';
import { formatBrazilianDate } from './suggestions-and-dates';
import { formatCovenantMilestoneSummary } from './formatting';
import {
  ONE_TIME_MILESTONE_COMPLETED_VALUES,
  hydrateMemberCovenantProgress,
  resolveEffectiveCovenantProgress,
  resolvePersonEligibility,
  sortEligiblePeopleByPriority,
} from './eligibility-and-priority';
import { buildPersonMissionaryHistory } from './person-history';
import type {
  GuidedEligiblePerson,
  GuidedLastMeetingSummary,
  GuidedMeetingInitialData,
  WardResponsibleCallingOption,
  WardResponsibleDirectory,
  WardResponsibleMemberOption,
} from './types';

/**
 * Monta o diretório pesquisável de chamados e membros da ala para seleção de responsáveis
 * e participantes da coordenação missionária.
 */
export function getWardResponsibleDirectory(unitId: string): WardResponsibleDirectory {
  const unitCallings = db.getUnitCallings(unitId);
  const unitMembers = db.getMembers(unitId).filter(m => !m.isFriendOfChurch);
  const memberById = new Map(unitMembers.map(m => [m.id, m]));
  const profile = db.getUnitProfile(unitId);

  const callingOptions: WardResponsibleCallingOption[] = [];
  const seenCallingKeys = new Set<string>();

  for (const c of unitCallings) {
    const title = (c.title || c.organization || '').trim();
    if (!title) continue;
    const memberName = (c.memberName || (c.memberId ? memberById.get(c.memberId)?.fullName : '') || '').trim() || undefined;
    const label = memberName ? `${memberName} · ${title}` : `${title}${c.organization && c.organization !== title ? ` (${c.organization})` : ''}`;
    const dedupeKey = `${title.toLowerCase()}::${(memberName || '').toLowerCase()}`;
    if (seenCallingKeys.has(dedupeKey)) continue;
    seenCallingKeys.add(dedupeKey);
    callingOptions.push({
      id: c.id,
      callingTitle: title,
      organization: c.organization || '',
      memberId: c.memberId,
      memberName,
      label,
    });
  }

  for (const group of profile?.leadership || []) {
    for (const pos of group.positions || []) {
      const title = (pos.title || '').trim();
      const memberName = (pos.name || '').trim() || undefined;
      if (!title) continue;
      const dedupeKey = `${title.toLowerCase()}::${(memberName || '').toLowerCase()}`;
      if (seenCallingKeys.has(dedupeKey)) continue;
      seenCallingKeys.add(dedupeKey);
      callingOptions.push({
        id: pos.id || dedupeKey,
        callingTitle: title,
        organization: group.groupName || '',
        memberName,
        label: memberName ? `${memberName} · ${title}` : title,
      });
    }
  }

  callingOptions.sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));

  const members: WardResponsibleMemberOption[] = unitMembers
    .map(m => {
      const org = resolveMemberAttendanceGroup(m);
      return {
        id: m.id,
        fullName: m.fullName,
        gender: m.gender,
        organization: org && org !== 'Não definido' ? org : undefined,
      };
    })
    .sort((a, b) => a.fullName.localeCompare(b.fullName, 'pt-BR'));

  return {
    callings: callingOptions,
    members,
  };
}

/**
 * Consulta e formata as informações principais de uma pessoa para exibição na reunião
 * sem inventar dados nem exibir mensagens como "Não informado".
 */
export function resolvePersonPrimaryInfo(m: Member, unitId: string): {
  ageText?: string;
  organization?: string;
  callings?: string[];
  familyInfo?: { familyName: string; membersSummary?: string };
} {
  // 1. Idade
  const exactAge = calculateAge(m);
  let ageText: string | undefined = undefined;
  if (exactAge !== null && exactAge !== undefined && !isNaN(exactAge)) {
    const formatted = formatAge(exactAge);
    if (formatted) ageText = formatted;
  } else if (m.ageRange && m.ageRange !== 'Não informado') {
    ageText = `${m.ageRange} anos`;
  }

  // 2. Organização à qual pertence
  let organization: string | undefined = undefined;
  if (!m.isFriendOfChurch) {
    const org = resolveMemberAttendanceGroup(m);
    if (org && org !== 'Não definido') {
      organization = org;
    }
  } else if (m.friendInfo?.responsibleOrg && m.friendInfo.responsibleOrg !== 'Não definido') {
    organization = m.friendInfo.responsibleOrg;
  }

  // 3. Chamado atual
  const callingsList = db.getMemberCallings(unitId, m.id, m.fullName);
  const callings = callingsList.map(c => c.title || c.organization).filter(Boolean);

  // 4. Integrantes da família vinculada
  let familyInfo: { familyName: string; membersSummary?: string } | undefined = undefined;
  const fam = db.getFamilyForMember(unitId, m.id);
  if (fam) {
    const otherMembers = fam.members
      .filter(link => link.memberId !== m.id)
      .map(link => {
        const otherMem = db.getMember(link.memberId);
        if (!otherMem || otherMem.unitId !== unitId) return null;
        const role = formatFamilyRoleLabel(link.role, otherMem.gender);
        const firstName = otherMem.fullName.trim().split(' ')[0];
        return `${firstName} (${role})`;
      })
      .filter(Boolean) as string[];

    familyInfo = {
      familyName: fam.name,
      membersSummary: otherMembers.length > 0 ? otherMembers.join(', ') : undefined,
    };
  }

  return {
    ageText,
    organization,
    callings: callings.length > 0 ? callings : undefined,
    familyInfo,
  };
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
  const defaultDate = formatLocalDate(now);
  const defaultTime = schedule?.time || '19:30';
  const defaultFormat: 'presencial' | 'online' = schedule?.onlineUrl ? 'online' : 'presencial';
  const defaultLocationOrLink = schedule?.onlineUrl || schedule?.location || '';

  const allMembers = db.getMembers(unitId);

  // 1. Participantes sugeridos com base no Manual Geral 23.4
  const suggestedParticipants: MissionaryMeetingParticipant[] = [];
  const addedNames = new Set<string>();

  // Líder de Missão da Ala (se chamado)
  if (leader?.name) {
    suggestedParticipants.push({
      name: leader.name,
      callingTitle: leader.title || 'Líder de Missão da Ala',
      present: false, // O líder confirma quem realmente esteve presente
    });
    addedNames.add(leader.name.toLowerCase());
  }

  // Busca chamados da unidade conforme Manual Geral 23.4:
  // - Presidência do Quórum de Élderes (Conselheiro designado)
  // - Presidência da Sociedade de Socorro (Conselheira designada)
  // - Presidência da Primária (Conselheira designada)
  // - Missionários da ala (se chamados)
  // - Um assistente do quórum de sacerdotes / integrante da presidência das Moças mais velhas
  // REGRA: NÃO incluir Bispado, Secretários nem cargos auxiliares não ligados à coordenação (professores, música, etc.)
  const callings = db.getUnitCallings(unitId);
  const relevantOrgKeywords = ['élderes', 'elderes', 'socorro', 'primária', 'primaria', 'missionár', 'missionar', 'rapazes', 'moças', 'mocas'];
  const excludedKeywords = [
    'bispo',
    'bispado',
    'secretário',
    'secretario',
    'conselheiro do bispo',
    'professor',
    'instrutor',
    'ministrador',
    'berçário',
    'bercario',
    'música',
    'musica',
    'pianista',
    'organista',
    'regente',
    'atividades',
  ];
  const leadershipKeywords = ['presidente', 'conselheir', 'assistent', 'líder', 'lider'];

  for (const c of callings) {
    const org = (c.organization || '').toLowerCase();
    const title = (c.title || '').toLowerCase();
    const isExcluded = excludedKeywords.some(k => title.includes(k) || org.includes(k));
    if (isExcluded) continue;

    const isMissionaryRole = org.includes('missionár') || org.includes('missionar') || title.includes('missionár') || title.includes('missionar');
    const isRelevantOrg = relevantOrgKeywords.some(k => org.includes(k) || title.includes(k));
    const isCoordinationLeadership = isMissionaryRole || leadershipKeywords.some(k => title.includes(k));

    if (isRelevantOrg && isCoordinationLeadership && c.memberName && !addedNames.has(c.memberName.toLowerCase())) {
      suggestedParticipants.push({
        memberId: c.memberId,
        name: c.memberName,
        callingTitle: c.title || c.organization,
        present: false, // O líder confirma presença na reunião
      });
      addedNames.add(c.memberName.toLowerCase());
    }
  }

  // Adiciona missionários de tempo integral caso não estejam explícitos
  if (!addedNames.has('missionários de tempo integral') && !addedNames.has('missionárias')) {
    suggestedParticipants.push({
      name: 'Missionários de Tempo Integral',
      callingTitle: 'Élderes / Sisters da Unidade',
      present: false, // O líder confirma presença na reunião
    });
  }

  // Janela recente das últimas até 4 reuniões sacramentais concluídas (Estaca/Unidade + Grupos)
  let recentSacramentWindow = 0;
  let recentPresenceCountByMember = new Map<string, number>();
  try {
    ({ recentSacramentWindow, recentPresenceCountByMember } = computeRecentSacramentWindow(unitId, 4));
  } catch (err) {
    console.error('Erro ao calcular presença sacramental recente:', err);
  }

  // Detecção de famílias em que nem todos são membros (Manual Geral 23.4)
  const memberById = new Map(allMembers.map(m => [m.id, m]));
  const partMemberIds = new Set<string>();
  const partMemberBaptizedIds = new Set<string>();
  try {
    const unitFamilies = db.getFamilies(unitId);
    for (const fam of unitFamilies) {
      const famMembers = fam.members
        .map(link => memberById.get(link.memberId))
        .filter((m): m is Member => Boolean(m && m.unitId === unitId));
      if (famMembers.length < 2) continue;

      const hasFriend = famMembers.some(
        m => Boolean(m.isFriendOfChurch || calculateMemberStatus(m) === 'amigo_da_igreja')
      );
      const baptizedMembers = famMembers.filter(
        m => !m.isFriendOfChurch && calculateMemberStatus(m) !== 'amigo_da_igreja'
      );
      if (hasFriend && baptizedMembers.length > 0) {
        for (const fm of famMembers) {
          partMemberIds.add(fm.id);
        }
        for (const bm of baptizedMembers) {
          partMemberBaptizedIds.add(bm.id);
        }
      }
    }
  } catch (err) {
    console.error('Erro ao analisar famílias parcialmente membros:', err);
  }

  // Histórico de reuniões anteriores (usado também para lembrar último acompanhamento por pessoa)
  const allUnitMeetings = db.getMissionaryCoordinationMeetings(stakeId);
  const draftMeetingIds = new Set(allUnitMeetings.filter(m => m.isDraft).map(m => m.id));
  const allActions = db.getMissionaryActions(stakeId, unitId);
  const allFinalizedActions = allActions.filter(
    a => !(a.meetingId && draftMeetingIds.has(a.meetingId))
  );

  const previousMeetings = allUnitMeetings.filter(
    m => m.unitId === unitId && !m.isDraft && m.id !== meetingId
  );
  previousMeetings.sort((a, b) => b.date.localeCompare(a.date));

  const historicalMilestoneDatesByPerson = new Map<
    string,
    Partial<Record<OneTimeCovenantMilestoneKey, string>>
  >();
  for (const prevMeeting of [...previousMeetings].reverse()) {
    for (const disc of prevMeeting.discussions || []) {
      if (!disc.covenantProgressPatch) continue;
      const patchRecord = disc.covenantProgressPatch as Record<string, unknown>;
      const existingDates = historicalMilestoneDatesByPerson.get(disc.personId) || {};
      let changed = false;

      for (const [field, completedVal] of Object.entries(ONE_TIME_MILESTONE_COMPLETED_VALUES) as Array<
        [OneTimeCovenantMilestoneKey, string]
      >) {
        if (!Object.prototype.hasOwnProperty.call(patchRecord, field)) continue;
        const patchVal = patchRecord[field];
        if (patchVal === completedVal) {
          if (!existingDates[field]) {
            existingDates[field] = prevMeeting.date;
            changed = true;
          }
        } else if (existingDates[field]) {
          delete existingDates[field];
          changed = true;
        }
      }

      if (changed || Object.keys(existingDates).length > 0) {
        historicalMilestoneDatesByPerson.set(disc.personId, existingDates);
      }
    }
  }

  const lastDiscussionByPerson = new Map<string, GuidedEligiblePerson['lastDiscussionSummary']>();
  for (const prevMeeting of previousMeetings) {
    for (const disc of prevMeeting.discussions || []) {
      if (lastDiscussionByPerson.has(disc.personId)) continue;
      const cleanAnswers: Record<string, string> = {};
      for (const [k, v] of Object.entries(disc.answers || {})) {
        if (v && v.trim()) cleanAnswers[k] = v.trim();
      }
      const cleanNotes = disc.notes?.trim() || undefined;
      const milestoneItems = disc.covenantProgressPatch
        ? formatCovenantMilestoneSummary(
            resolveEffectiveCovenantProgress(undefined, disc.covenantProgressPatch)
          ).map(item => `${item.label}: ${item.valueLabel}`)
        : [];
      if (Object.keys(cleanAnswers).length > 0 || cleanNotes || milestoneItems.length > 0) {
        lastDiscussionByPerson.set(disc.personId, {
          date: prevMeeting.date,
          displayDate: formatBrazilianDate(prevMeeting.date),
          answers: cleanAnswers,
          notes: cleanNotes,
          ...(milestoneItems.length > 0 ? { milestones: milestoneItems } : {}),
        });
      }
    }
  }

  const buildMilestoneFields = (m: Member, hasActiveCallings = false) => {
    const eligibility = resolvePersonEligibility(m);
    const covenantProgress = hydrateMemberCovenantProgress(
      m,
      hasActiveCallings,
      historicalMilestoneDatesByPerson.get(m.id)
    );
    return {
      ...eligibility,
      covenantProgress,
      ...(recentSacramentWindow > 0
        ? {
            recentSacramentCount: recentPresenceCountByMember.get(m.id) || 0,
            recentSacramentWindow,
          }
        : {}),
      ...(partMemberIds.has(m.id) ? { isPartMemberFamily: true } : {}),
      ...(lastDiscussionByPerson.has(m.id)
        ? { lastDiscussionSummary: lastDiscussionByPerson.get(m.id) }
        : {}),
    };
  };

  // 2. Amigos da Igreja
  const friends: GuidedEligiblePerson[] = allMembers
    .filter(m => m.isFriendOfChurch || calculateMemberStatus(m) === 'amigo_da_igreja')
    .map(m => {
      const primary = resolvePersonPrimaryInfo(m, unitId);
      const milestoneFields = buildMilestoneFields(m, Boolean(primary.callings?.length));
      const personHistory = buildPersonMissionaryHistory({
        personId: m.id,
        category: 'amigo',
        gender: m.gender,
        ageGroup: milestoneFields.ageGroup,
        callings: primary.callings,
        covenantProgress: milestoneFields.covenantProgress,
        previousMeetings,
        allFinalizedActions,
      });
      return {
        id: m.id,
        fullName: m.fullName,
        category: 'amigo' as const,
        gender: m.gender,
        ageRange: m.ageRange,
        phone: m.phone,
        friendInfo: m.friendInfo,
        attendanceNotes: m.friendInfo?.notes || '',
        ...primary,
        ...milestoneFields,
        personHistory,
      };
    })
    .sort((a, b) => a.fullName.localeCompare(b.fullName, 'pt-BR'));

  // 3. Membros Recém-Batizados (< 12 meses) e 2º Ano no Caminho do Convênio (12 a 23 meses)
  const mapConvertPerson = (m: Member): GuidedEligiblePerson => {
    const bDate = getMemberBaptismDate(m);
    const months = getMonthsSinceBaptism(m) ?? 0;
    const daysSinceBaptism = getNewMemberTenureDays(m) ?? undefined;
    const primary = resolvePersonPrimaryInfo(m, unitId);
    const milestoneFields = buildMilestoneFields(m, Boolean(primary.callings?.length));
    const personHistory = buildPersonMissionaryHistory({
      personId: m.id,
      category: 'novo_membro',
      gender: m.gender,
      ageGroup: milestoneFields.ageGroup,
      monthsSinceBaptism: months,
      hasAaronicPriesthood: m.gender === 'M' ? Boolean(m.hasAaronicPriesthood) : undefined,
      callings: primary.callings,
      covenantProgress: milestoneFields.covenantProgress,
      previousMeetings,
      allFinalizedActions,
    });
    return {
      id: m.id,
      fullName: m.fullName,
      category: 'novo_membro' as const,
      gender: m.gender,
      ageRange: m.ageRange,
      baptismDate: bDate ? formatBaptismDate(bDate) || bDate : undefined,
      durationText: getNewMemberDurationText(m) || 'Novo membro',
      monthsSinceBaptism: months,
      ...(daysSinceBaptism !== undefined
        ? {
            daysSinceBaptism,
            isFirst15Days: daysSinceBaptism <= 15,
            isFirst30Days: daysSinceBaptism <= 30,
          }
        : {}),
      phone: m.phone,
      ...(m.gender === 'M'
        ? {
            hasAaronicPriesthood: Boolean(m.hasAaronicPriesthood),
            aaronicPriesthoodDate: m.aaronicPriesthoodDate,
          }
        : {}),
      ...primary,
      ...milestoneFields,
      personHistory,
    };
  };

  const recentConverts: GuidedEligiblePerson[] = allMembers
    .filter(m => !m.isFriendOfChurch && calculateMemberStatus(m) === 'novo_membro')
    .map(mapConvertPerson)
    .sort((a, b) => (a.monthsSinceBaptism ?? 99) - (b.monthsSinceBaptism ?? 99));

  const recentConvertIds = new Set(recentConverts.map(c => c.id));

  const secondYearConverts: GuidedEligiblePerson[] = allMembers
    .filter(m => {
      if (m.isFriendOfChurch || recentConvertIds.has(m.id)) return false;
      const bDate = getMemberBaptismDate(m);
      if (!bDate) return false;
      const months = getMonthsSinceBaptism(m);
      return months !== null && months >= 12 && months < 24;
    })
    .map(mapConvertPerson)
    .sort((a, b) => (a.monthsSinceBaptism ?? 99) - (b.monthsSinceBaptism ?? 99));

  // 4. Membros que precisam de acompanhamento (retornando, em queda ou famílias parcialmente membros)
  let returningMembers: GuidedEligiblePerson[] = [];
  try {
    const analysis = getUnitMemberAttendanceAnalysis(unitId, allMembers);
    const candidateIds = new Set<string>();

    for (const [mId, summary] of analysis.summaries.entries()) {
      if (summary.isReturned || summary.isNoRecentPresence || summary.isDropRecent) {
        candidateIds.add(mId);
      }
    }

    for (const pmId of partMemberBaptizedIds) {
      candidateIds.add(pmId);
    }

    const seenMemberIds = new Set<string>();
    returningMembers = allMembers
      .filter(m => {
        if (!candidateIds.has(m.id) || m.isFriendOfChurch || calculateMemberStatus(m) === 'novo_membro') {
          return false;
        }
        if (seenMemberIds.has(m.id)) return false;
        seenMemberIds.add(m.id);
        return true;
      })
      // Lista completa preservada para busca e filtros no frontend (sem slice antecipado)
      .map(m => {
        const s = analysis.summaries.get(m.id);
        let note = 'Apoio e acolhimento da unidade';
        if (s?.isReturned) note = 'Retornou recentemente às reuniões';
        else if (s?.isDropRecent) note = 'Queda recente de frequência';
        else if (s?.isNoRecentPresence) note = 'Sem presença nas reuniões recentes';
        else if (partMemberBaptizedIds.has(m.id)) note = 'Família em que nem todos são membros';

        const primary = resolvePersonPrimaryInfo(m, unitId);
        const bDate = getMemberBaptismDate(m);
        const months = getMonthsSinceBaptism(m);
        const milestoneFields = buildMilestoneFields(m, Boolean(primary.callings?.length));
        const personHistory = buildPersonMissionaryHistory({
          personId: m.id,
          category: 'retornando',
          gender: m.gender,
          ageGroup: milestoneFields.ageGroup,
          monthsSinceBaptism: months,
          hasAaronicPriesthood: m.gender === 'M' ? Boolean(m.hasAaronicPriesthood) : undefined,
          callings: primary.callings,
          covenantProgress: milestoneFields.covenantProgress,
          previousMeetings,
          allFinalizedActions,
        });
        return {
          id: m.id,
          fullName: m.fullName,
          category: 'retornando' as const,
          gender: m.gender,
          ageRange: m.ageRange,
          baptismDate: bDate ? formatBaptismDate(bDate) || bDate : undefined,
          ...(months !== null && months !== undefined ? { monthsSinceBaptism: months } : {}),
          phone: m.phone,
          attendanceNotes: note,
          ...primary,
          ...milestoneFields,
          personHistory,
        };
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'pt-BR'));
  } catch (err) {
    console.error('Erro ao analisar membros retornando:', err);
  }

  // 5. Ações pendentes da unidade e ações concluídas aguardando avaliação de resultado (exclui ações de rascunhos)
  const pendingActions = allFinalizedActions
    .filter(
      a =>
        a.status === 'planned' ||
        a.status === 'in_progress' ||
        a.status === 'not_completed' ||
        a.status === 'unverified' ||
        (a.status as any) === 'nao_realizada' ||
        (a.status === 'completed' && (!a.outcome || a.outcome === 'unassessed'))
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const responsibleDirectory = getWardResponsibleDirectory(unitId);

  // 6. Rascunho existente (visível somente para a conta que o criou) e suas ações vinculadas
  let existingDraft: MissionaryCoordinationMeeting | null = null;
  let existingDraftActions: MissionaryCoordinationAction[] = [];

  if (meetingId) {
    const found = db.getMissionaryCoordinationMeeting(meetingId);
    if (found && found.unitId === unitId && isMissionaryDraftVisibleToUser(found, user)) {
      existingDraft = found;
    }
  } else {
    // Busca rascunho mais recente não finalizado da conta atual na unidade
    const unitMeetings = allUnitMeetings.filter(
      m => m.unitId === unitId && m.isDraft && isMissionaryDraftVisibleToUser(m, user)
    );
    if (unitMeetings.length > 0) {
      unitMeetings.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      existingDraft = unitMeetings[0];
    }
  }

  if (existingDraft) {
    existingDraftActions = allActions.filter(a => a.meetingId === existingDraft!.id);
  }

  // 7. Resumo da última reunião finalizada (Bloco A da revisão)
  const lastCompleted = previousMeetings[0] || null;

  let lastMeetingSummary: GuidedLastMeetingSummary | null = null;
  if (lastCompleted) {
    const unassessedCount = allActions.filter(
      a =>
        !(a.meetingId && draftMeetingIds.has(a.meetingId)) &&
        a.status === 'completed' &&
        (!a.outcome || a.outcome === 'unassessed')
    ).length;

    lastMeetingSummary = {
      meetingId: lastCompleted.id,
      date: lastCompleted.date,
      displayDate: formatBrazilianDate(lastCompleted.date),
      notes: lastCompleted.notes,
      actionsPlannedCount: lastCompleted.summarySnapshot?.actionsPlanned || (lastCompleted.newActionItemIds?.length || 0),
      generalTopicsSummary: {
        progressReportUpdated: lastCompleted.generalTopics?.progressReportUpdated,
        newReferrals: lastCompleted.generalTopics?.newReferrals === 'sim',
        convertReferral: lastCompleted.generalTopics?.convertReferral === 'sim',
        visitingOpportunities: lastCompleted.generalTopics?.visitingOpportunities === 'sim',
        youthInvolvement: lastCompleted.generalTopics?.youthInvolvement === 'sim',
        wardCouncilMatters: lastCompleted.generalTopics?.wardCouncilMattersDetail,
        stakeSupportNeeded: lastCompleted.generalTopics?.stakeSupportNeededDetail,
      },
      resultsToVerifyCount: unassessedCount,
    };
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
    secondYearConverts,
    returningMembers,
    pendingActions,
    existingDraft,
    existingDraftActions,
    lastMeetingSummary,
    leaderPhone: leader?.phone,
    cleanLeaderPhone: leader?.cleanPhone,
    canEdit,
    responsibleDirectory,
  };
}
