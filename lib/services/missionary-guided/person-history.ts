import type {
  Member,
  MemberCovenantProgress,
  MissionaryCoordinationAction,
  MissionaryCoordinationMeeting,
  OneTimeCovenantMilestoneKey,
  User,
} from '../../types';
import { db } from '../../storage';
import { requireActiveStake } from '../stake-organizations';
import { canUserEditUnitMissionaryCoordination } from '../stake-mission-coordination';
import { getMonthsSinceBaptism } from '../../analytics/member-status';
import {
  ONE_TIME_MILESTONE_COMPLETED_VALUES,
  hydrateMemberCovenantProgress,
  resolvePersonEligibility,
  resolvePersonLanguage,
} from './eligibility-and-priority';
import { formatBrazilianDate, parseMultiSelectAnswer } from './suggestions-and-dates';
import { formatCovenantMilestoneSummary, formatMissionaryQuestionLabel } from './formatting';
import type {
  PersonAgeGroup,
  PersonHistoryStage,
  PersonHistoryTopicGroup,
  PersonHistoryTopicItem,
  PersonMissionaryHistory,
} from './types';

const OBSOLETE_CONVERT_MILESTONE_KEYS = new Set<keyof MemberCovenantProgress>([
  'postBaptismLessonsStatus',
  'churchAccount',
  'tithingOrientationStatus',
  'familySearchAccount',
  'ordinanceCardStatus',
  'firstTempleTripStatus',
]);

const OBSOLETE_CONVERT_QUESTION_KEYS = new Set<string>([
  'licoes',
  'licoes_pos_batismo',
  'conta_igreja',
  'familysearch',
  'cartao_ordenancas',
  'primeira_ida_templo',
  'ensino',
  'licoes_membro',
  'batismo',
  'batismo_preparacao',
  'estudo_escrituras',
]);

const OBSOLETE_CONVERT_ACTION_TOPICS = new Set<string>([
  'licoes',
  'conta_igreja',
  'ensino',
  'batismo',
]);

const OBSOLETE_CONVERT_ACTION_REGEX =
  /liç(?:ão|ões)\s+pós-batismo|criar.*conta da igreja|confirmar nrm|ensino missionário|data de batismo|cartão de ordenança|primeira ida ao templo|1ª ida ao templo/i;

const FULL_JOURNEY_IGNORED_ANSWER_VALUES = new Set<string>([
  'sem convite no momento',
  'apenas liderança local no momento',
  'não se aplica',
  'nao se aplica',
  'ainda não iniciado',
  'nenhum',
]);

function resolveActionHistoryTopicKey(
  act: Pick<MissionaryCoordinationAction, 'topicKey' | 'what'>,
  stage: PersonHistoryStage,
  includeFullJourney = false
): string {
  const explicit = (act.topicKey || '').trim().toLowerCase();
  const whatLower = (act.what || '').toLowerCase();

  if (explicit === 'amizades' || explicit === 'acolhimento') return 'amizades';
  if (explicit === 'ministracao' || explicit === 'ministradores') return 'ministracao';
  if (explicit === 'licoes' || explicit === 'licoes_pos_batismo') {
    return includeFullJourney || stage === 'recem_converso' ? 'licoes' : 'convenio_servico';
  }
  if (
    explicit === 'templo' ||
    explicit === 'conta_igreja' ||
    explicit === 'dizimo' ||
    explicit === 'familysearch' ||
    explicit === 'recomendacao_templo' ||
    explicit === 'investidura'
  ) {
    if (includeFullJourney || stage === 'recem_converso') return 'templo';
    return 'convenio_servico';
  }
  if (explicit === 'ensino' || explicit === 'batismo' || explicit === 'duvidas_desafios') return 'ensino';
  if (
    explicit === 'sacerdocio' ||
    explicit === 'sacerdocio_aaronico' ||
    explicit === 'sacerdocio_melquisedeque' ||
    explicit === 'chamado' ||
    explicit === 'chamados' ||
    explicit === 'seminario' ||
    explicit === 'instituto'
  ) {
    return 'convenio_servico';
  }
  if (
    explicit === 'participacao' ||
    explicit === 'convites' ||
    explicit === 'visitas' ||
    explicit === 'contato' ||
    explicit === 'nutricao_espiritual'
  ) {
    return 'participacao';
  }

  if (/amizade|acolhimento|família anfitriã|família.*acompanhar|reaproximação/i.test(whatLower)) return 'amizades';
  if (/ministra(?:ção|dor)/i.test(whatLower)) return 'ministracao';
  if (/liç(?:ão|ões)\s+pós-batismo/i.test(whatLower)) {
    return includeFullJourney || stage === 'recem_converso' ? 'licoes' : 'convenio_servico';
  }
  if (/batism|livro de mórmon|ensinar|lições missionárias|dúvida|duvida|desafio/i.test(whatLower)) {
    return includeFullJourney || stage === 'amigo' ? 'ensino' : 'participacao';
  }
  if (/sacramental|carona|transporte|convite|visita|atividade|mensagem|vem, e segue-me|escrituras/i.test(whatLower)) {
    return 'participacao';
  }
  if (/conta da igreja|dízimo|dizimo|doaç|familysearch|recomendação|templo|ordenança|investidura/i.test(whatLower)) {
    return includeFullJourney || stage === 'recem_converso' ? 'templo' : 'convenio_servico';
  }
  if (/sacerdócio|chamado|seminário|instituto/i.test(whatLower)) {
    return 'convenio_servico';
  }

  return 'participacao';
}

function resolveQuestionHistoryTopicKey(
  questionKey: string,
  stage: PersonHistoryStage,
  includeFullJourney = false
): string {
  const k = questionKey.trim().toLowerCase();
  if (k === 'amizades' || k === 'acolhimento') return 'amizades';
  if (k === 'ministracao' || k === 'ministradores') return 'ministracao';
  if (k === 'licoes_pos_batismo' || k === 'licoes') return 'licoes';
  if (k === 'conta_igreja' || k === 'dizimo' || k === 'familysearch' || k === 'templo') return 'templo';
  if (k === 'recomendacao_templo') return includeFullJourney || stage === 'recem_converso' ? 'templo' : 'convenio_servico';
  if (
    k === 'licoes_membro' ||
    k === 'ensino' ||
    k === 'batismo_preparacao' ||
    k === 'batismo' ||
    k === 'estudo_escrituras'
  ) {
    return 'ensino';
  }
  if (
    k === 'sacerdocio' ||
    k === 'sacerdocio_aaronico' ||
    k === 'sacerdocio_melquisedeque' ||
    k === 'investidura' ||
    k === 'chamados' ||
    k === 'seminario' ||
    k === 'instituto'
  ) {
    return 'convenio_servico';
  }
  return 'participacao';
}

/**
 * Monta o histórico resumido e curado por ciclo de vida do membro (Amigo, Recém-Converso ou Retorno > 12m),
 * agrupado por tópicos para exibição no dropdown da Reunião Guiada ou na página de histórico individual.
 */
export function buildPersonMissionaryHistory(params: {
  personId: string;
  category: 'amigo' | 'novo_membro' | 'retornando';
  gender?: 'M' | 'F';
  ageGroup?: PersonAgeGroup;
  monthsSinceBaptism?: number | null;
  hasAaronicPriesthood?: boolean;
  callings?: string[];
  covenantProgress?: MemberCovenantProgress;
  friendInfo?: Member['friendInfo'];
  previousMeetings: MissionaryCoordinationMeeting[];
  allFinalizedActions: MissionaryCoordinationAction[];
  includeFullJourney?: boolean;
}): PersonMissionaryHistory {
  const includeFullJourney = Boolean(params.includeFullJourney);
  const stage: PersonHistoryStage =
    params.category === 'amigo'
      ? 'amigo'
      : params.monthsSinceBaptism !== null &&
          params.monthsSinceBaptism !== undefined &&
          params.monthsSinceBaptism < 12
        ? 'recem_converso'
        : 'membro_retornando';

  const progress = params.covenantProgress || {};
  const wardFriends = (progress.wardFriends || []).filter(f => f && f.name && f.name.trim());
  const savedNotes = progress.coordinationNotes?.trim() || undefined;
  const savedNotesDate = savedNotes ? progress.coordinationNotesUpdatedAt : undefined;

  let archivedObsoleteCount = 0;

  const bucketMap = new Map<string, PersonHistoryTopicItem[]>();
  const addItem = (topicKey: string, item: PersonHistoryTopicItem) => {
    const list = bucketMap.get(topicKey) || [];
    list.push(item);
    bucketMap.set(topicKey, list);
  };

  // 0. Registros iniciais da fase de Amigo da Igreja (quando exibindo jornada completa)
  if (includeFullJourney && params.friendInfo) {
    if (params.friendInfo.invitedByName?.trim()) {
      const invitedLabel =
        params.gender === 'F'
          ? 'Convidada por'
          : params.gender === 'M'
            ? 'Convidado por'
            : 'Contato inicial / Indicação';
      addItem('ensino', {
        id: 'friend-invited-by',
        kind: 'milestone',
        label: `${invitedLabel}: ${params.friendInfo.invitedByName.trim()}`,
        statusTone: 'primary',
        removable: false,
      });
    }
    if (params.friendInfo.howMet?.trim()) {
      addItem('ensino', {
        id: 'friend-how-met',
        kind: 'milestone',
        label: `Como conheceu a Igreja: ${params.friendInfo.howMet.trim()}`,
        statusTone: 'neutral',
        removable: false,
      });
    }
    if (params.friendInfo.targetBaptismDate?.trim()) {
      const bapDate = params.friendInfo.targetBaptismDate.trim();
      addItem('ensino', {
        id: 'friend-target-baptism',
        kind: 'milestone',
        label: `Meta batismal: ${formatBrazilianDate(bapDate)}`,
        date: bapDate,
        displayDate: formatBrazilianDate(bapDate),
        statusTone: 'primary',
        removable: false,
      });
    }
  }

  // 1. Vínculos de Amizade na Igreja e Marcos Persistentes
  if (wardFriends.length > 0) {
    addItem('amizades', {
      id: 'ward-friends-summary',
      kind: 'friend_link',
      label: `Amizade na Igreja: ${wardFriends.map(f => f.name.trim()).join(', ')}`,
      detail: 'Referência da unidade para acolhimento e contato',
      statusTone: 'success',
      removable: true,
      sourceRef: { isWardFriends: true },
    });
  }

  const milestoneSummaries = formatCovenantMilestoneSummary(progress);
  for (const ms of milestoneSummaries) {
    const key = ms.key as keyof MemberCovenantProgress;
    if (key === 'wardFriends' || key === 'ministeringNames' || key === 'callingAssignmentDetail') continue;

    if (includeFullJourney && (progress as Record<string, unknown>)[key] === 'nao_se_aplica') {
      continue;
    }

    if (!includeFullJourney && stage === 'membro_retornando' && OBSOLETE_CONVERT_MILESTONE_KEYS.has(key)) {
      archivedObsoleteCount++;
      continue;
    }

    let topicKey = 'convenio_servico';
    if (key === 'ministeringStatus') {
      topicKey = 'ministracao';
    } else if (key === 'postBaptismLessonsStatus') {
      topicKey = 'licoes';
    } else if (
      key === 'churchAccount' ||
      key === 'tithingOrientationStatus' ||
      key === 'familySearchAccount' ||
      key === 'ordinanceCardStatus' ||
      key === 'firstTempleTripStatus'
    ) {
      topicKey = 'templo';
    } else if (key === 'templeRecommendStatus' || key === 'endowmentStatus') {
      topicKey = includeFullJourney || stage === 'recem_converso' ? 'templo' : 'convenio_servico';
    }

    const detailParts: string[] = [];
    if (key === 'ministeringStatus' && progress.ministeringNames?.trim()) {
      detailParts.push(`Dupla: ${progress.ministeringNames.trim()}`);
    }
    if (key === 'callingProgressStatus' && progress.callingAssignmentDetail?.trim()) {
      detailParts.push(`Designação: ${progress.callingAssignmentDetail.trim()}`);
    }
    const extraDetail = detailParts.length > 0 ? detailParts.join(' · ') : undefined;
    const completedDate = ms.isCompleted
      ? progress.milestoneCompletedAt?.[key as OneTimeCovenantMilestoneKey]
      : undefined;

    const isActiveUnitCalling =
      key === 'callingProgressStatus' &&
      Boolean(params.callings && params.callings.length > 0) &&
      progress.callingProgressStatus === 'chamado_ativo';

    if (isActiveUnitCalling) {
      addItem(topicKey, {
        id: 'active-callings',
        kind: 'milestone',
        label: `Chamado ativo na ala: ${params.callings!.join(', ')}`,
        statusTone: 'success',
        removable: false,
      });
    } else {
      addItem(topicKey, {
        id: `ms-${ms.key}`,
        kind: 'milestone',
        label: `${ms.label}: ${ms.valueLabel}`,
        ...(extraDetail ? { detail: extraDetail } : {}),
        ...(completedDate
          ? {
              date: completedDate,
              displayDate: formatBrazilianDate(completedDate),
            }
          : {}),
        statusTone: ms.isCompleted ? 'success' : 'primary',
        removable: true,
        sourceRef: { milestoneField: key },
      });
    }
  }

  if (params.callings && params.callings.length > 0 && !progress.callingProgressStatus) {
    addItem('convenio_servico', {
      id: 'active-callings',
      kind: 'milestone',
      label: `Chamado ativo na ala: ${params.callings.join(', ')}`,
      statusTone: 'success',
      removable: false,
    });
  }

  // 2. Ações já realizadas para esta pessoa (excluindo rascunhos, planejadas futuras e canceladas)
  const completedActions = params.allFinalizedActions
    .filter(
      act =>
        act.relatedPersonId === params.personId &&
        (act.status === 'completed' || act.status === 'reviewed')
    )
    .sort((a, b) => (b.completedAt || b.updatedAt || b.createdAt).localeCompare(a.completedAt || a.updatedAt || a.createdAt));

  for (const act of completedActions) {
    if (!includeFullJourney && stage === 'membro_retornando') {
      const explicitTopic = (act.topicKey || '').trim().toLowerCase();
      if (
        OBSOLETE_CONVERT_ACTION_TOPICS.has(explicitTopic) ||
        OBSOLETE_CONVERT_ACTION_REGEX.test(act.what)
      ) {
        archivedObsoleteCount++;
        continue;
      }
    }

    const topicKey = resolveActionHistoryTopicKey(act, stage, includeFullJourney);
    const isoDate = (act.completedAt || act.dueDate || act.updatedAt || '').slice(0, 10);
    const outcomeText =
      act.outcome === 'achieved'
        ? 'Ajudou'
        : act.outcome === 'needs_follow_up'
          ? 'Em continuidade'
          : act.outcome === 'change_approach'
            ? 'Ajustar abordagem'
            : undefined;
    const detailParts = [
      act.who ? `Resp.: ${act.who}` : null,
      act.how ? act.how : null,
      outcomeText,
    ].filter(Boolean);

    addItem(topicKey, {
      id: `act-${act.id}`,
      kind: 'action',
      label: act.what,
      detail: detailParts.join(' · ') || undefined,
      date: isoDate || undefined,
      displayDate: isoDate ? formatBrazilianDate(isoDate) : undefined,
      statusTone: act.outcome === 'change_approach' ? 'warning' : 'success',
      removable: true,
      sourceRef: { actionId: act.id },
    });
  }

  // 3. Decisões e observações registradas nas reuniões anteriores
  const sortedMeetings = [...params.previousMeetings].sort((a, b) => b.date.localeCompare(a.date));
  const seenAnswers = new Set<string>();
  const seenNotes = new Set<string>();

  if (savedNotes) {
    seenNotes.add(savedNotes.toLowerCase());
    addItem('observacoes', {
      id: 'saved-coordination-note',
      kind: 'note',
      label: savedNotes,
      detail: 'Observação salva para próximas reuniões',
      date: savedNotesDate,
      displayDate: savedNotesDate ? formatBrazilianDate(savedNotesDate) : undefined,
      statusTone: 'primary',
      removable: true,
      sourceRef: { isSavedNote: true },
    });
  }

  for (const meeting of sortedMeetings) {
    const disc = (meeting.discussions || []).find(d => d.personId === params.personId);
    if (!disc) continue;

    for (const [qKey, rawVal] of Object.entries(disc.answers || {})) {
      let val = (rawVal || '').trim();
      if (!val) continue;

      if (!includeFullJourney && stage === 'membro_retornando' && OBSOLETE_CONVERT_QUESTION_KEYS.has(qKey)) {
        archivedObsoleteCount++;
        continue;
      }

      const topicKey = resolveQuestionHistoryTopicKey(qKey, stage, includeFullJourney);
      if (!includeFullJourney && stage === 'membro_retornando' && (topicKey === 'licoes' || topicKey === 'templo' || topicKey === 'ensino')) {
        archivedObsoleteCount++;
        continue;
      }

      if (includeFullJourney) {
        const filteredParts = val
          .split(';')
          .map(part => part.trim())
          .filter(part => part && !FULL_JOURNEY_IGNORED_ANSWER_VALUES.has(part.toLowerCase()));
        if (filteredParts.length === 0) continue;
        val = filteredParts.join(' · ');
      }

      const dedupeKey = `${qKey}::${val.toLowerCase()}`;
      if (seenAnswers.has(dedupeKey)) continue;
      seenAnswers.add(dedupeKey);

      addItem(topicKey, {
        id: `disc-${meeting.id}-${qKey}`,
        kind: 'discussion',
        label: `${formatMissionaryQuestionLabel(qKey)}: ${val}`,
        date: meeting.date,
        displayDate: formatBrazilianDate(meeting.date),
        statusTone: 'neutral',
        removable: true,
        sourceRef: { meetingId: meeting.id, questionKey: qKey },
      });
    }

    const histNote = disc.notes?.trim();
    if (histNote && !seenNotes.has(histNote.toLowerCase())) {
      seenNotes.add(histNote.toLowerCase());
      addItem('observacoes', {
        id: `note-${meeting.id}`,
        kind: 'note',
        label: histNote,
        detail: 'Registro da reunião',
        date: meeting.date,
        displayDate: formatBrazilianDate(meeting.date),
        statusTone: 'neutral',
        removable: true,
        sourceRef: { meetingId: meeting.id },
      });
    }
  }

  const lang = resolvePersonLanguage({ gender: params.gender, ageGroup: params.ageGroup });
  const ministeringHistoryTitle = params.gender
    ? lang.ministeringTitle
    : 'Ministração';

  const stageTopicCatalog: Record<
    PersonHistoryStage,
    Array<{ key: string; title: string; icon: string }>
  > = {
    amigo: [
      { key: 'amizades', title: 'Amizades e Acolhimento', icon: 'group' },
      { key: 'participacao', title: 'Participação, Reuniões e Convites', icon: 'church' },
      { key: 'ensino', title: 'Ensino Missionário e Preparação Batismal', icon: 'auto_stories' },
      { key: 'observacoes', title: 'Observações Registradas', icon: 'notes' },
    ],
    recem_converso: [
      { key: 'amizades', title: 'Amizades e Acolhimento', icon: 'group' },
      { key: 'ministracao', title: ministeringHistoryTitle, icon: 'handshake' },
      { key: 'licoes', title: 'Lições Pós-Batismo', icon: 'auto_stories' },
      { key: 'templo', title: 'Conta da Igreja, Dízimo, FamilySearch e Templo', icon: 'account_balance' },
      { key: 'convenio_servico', title: 'Sacerdócio, Serviço, Seminário e Instituto', icon: 'workspace_premium' },
      { key: 'participacao', title: 'Participação e Convites', icon: 'celebration' },
      { key: 'observacoes', title: 'Observações Registradas', icon: 'notes' },
    ],
    membro_retornando: [
      { key: 'amizades', title: 'Acolhimento, Amizades na Ala e Reaproximação', icon: 'volunteer_activism' },
      { key: 'ministracao', title: ministeringHistoryTitle, icon: 'handshake' },
      { key: 'participacao', title: 'Participação, Convites e Nutrição Espiritual', icon: 'celebration' },
      { key: 'convenio_servico', title: 'Templo, Sacerdócio e Serviço', icon: 'account_balance' },
      { key: 'observacoes', title: 'Observações Registradas', icon: 'notes' },
    ],
  };

  const fullJourneyTopicCatalog: Array<{ key: string; title: string; icon: string }> = [
    { key: 'ensino', title: 'Amigo da Igreja e Ensino Missionário', icon: 'auto_stories' },
    { key: 'amizades', title: 'Amizades e Acolhimento', icon: 'group' },
    { key: 'ministracao', title: ministeringHistoryTitle, icon: 'handshake' },
    { key: 'licoes', title: 'Lições Pós-Batismo', icon: 'menu_book' },
    { key: 'templo', title: 'Conta da Igreja, Dízimo, FamilySearch e Templo', icon: 'account_balance' },
    { key: 'convenio_servico', title: 'Sacerdócio, Serviço, Seminário e Instituto', icon: 'workspace_premium' },
    { key: 'participacao', title: 'Participação, Convites e Nutrição Espiritual', icon: 'celebration' },
    { key: 'observacoes', title: 'Observações Registradas', icon: 'notes' },
  ];

  const activeCatalog = includeFullJourney
    ? fullJourneyTopicCatalog
    : stageTopicCatalog[stage];

  const topics: PersonHistoryTopicGroup[] = [];
  let totalItemsCount = 0;

  for (const def of activeCatalog) {
    const items = bucketMap.get(def.key);
    if (items && items.length > 0) {
      topics.push({
        key: def.key,
        title: def.title,
        icon: def.icon,
        items,
      });
      totalItemsCount += items.length;
    }
  }

  return {
    stage,
    totalItemsCount,
    wardFriends,
    savedNotes,
    savedNotesDate,
    topics,
    archivedObsoleteCount,
  };
}

/**
 * Monta o histórico completo de acompanhamento missionário de um membro ou amigo da Igreja
 * para exibição na página "Ver histórico individual", preservando toda a jornada sem arquivar tópicos antigos.
 */
export function getMemberFullMissionaryHistory(
  member: Member,
  unitId?: string
): PersonMissionaryHistory {
  const effectiveUnitId = unitId || member.unitId;
  const unitObj = effectiveUnitId ? db.getUnit(effectiveUnitId) : undefined;
  const stakeId = unitObj?.stakeId;

  const callingNames = effectiveUnitId
    ? db
        .getMemberCallings(effectiveUnitId, member.id, member.fullName)
        .map(c => (c.title || c.organization || '').trim())
        .filter(Boolean)
    : [];

  let finalizedMeetings: MissionaryCoordinationMeeting[] = [];
  let finalizedActions: MissionaryCoordinationAction[] = [];

  if (stakeId) {
    const allStakeMeetings = db.getMissionaryCoordinationMeetings(stakeId);
    const draftMeetingIds = new Set(allStakeMeetings.filter(m => m.isDraft).map(m => m.id));
    finalizedMeetings = allStakeMeetings
      .filter(
        m => !m.isDraft && (m.discussions || []).some(d => d.personId === member.id)
      )
      .sort((a, b) => b.date.localeCompare(a.date));

    finalizedActions = db
      .getMissionaryActions(stakeId)
      .filter(
        a =>
          a.relatedPersonId === member.id &&
          (!a.meetingId || !draftMeetingIds.has(a.meetingId))
      );
  }

  const historicalCompletedDates: Partial<Record<OneTimeCovenantMilestoneKey, string>> = {};
  for (const prevMeeting of [...finalizedMeetings].reverse()) {
    const disc = (prevMeeting.discussions || []).find(d => d.personId === member.id);
    if (!disc?.covenantProgressPatch) continue;
    const patchRecord = disc.covenantProgressPatch as Record<string, unknown>;

    for (const [field, completedVal] of Object.entries(ONE_TIME_MILESTONE_COMPLETED_VALUES) as Array<
      [OneTimeCovenantMilestoneKey, string]
    >) {
      if (!Object.prototype.hasOwnProperty.call(patchRecord, field)) continue;
      if (patchRecord[field] === completedVal) {
        if (!historicalCompletedDates[field]) {
          historicalCompletedDates[field] = prevMeeting.date;
        }
      } else if (historicalCompletedDates[field]) {
        delete historicalCompletedDates[field];
      }
    }
  }

  const hydratedProgress = hydrateMemberCovenantProgress(
    member,
    callingNames.length > 0,
    historicalCompletedDates
  );

  const elig = resolvePersonEligibility(member);
  const monthsSinceBaptism = getMonthsSinceBaptism(member);
  const category: 'amigo' | 'novo_membro' | 'retornando' = member.isFriendOfChurch
    ? 'amigo'
    : monthsSinceBaptism !== null && monthsSinceBaptism < 12
      ? 'novo_membro'
      : 'retornando';

  return buildPersonMissionaryHistory({
    personId: member.id,
    category,
    gender: member.gender,
    ageGroup: elig.ageGroup,
    monthsSinceBaptism,
    hasAaronicPriesthood: member.hasAaronicPriesthood,
    callings: callingNames,
    covenantProgress: hydratedProgress,
    friendInfo: member.friendInfo,
    previousMeetings: finalizedMeetings,
    allFinalizedActions: finalizedActions,
    includeFullJourney: true,
  });
}

/**
 * Retira itens selecionados do histórico realizado de uma pessoa (corrigindo marcações equivocadas),
 * incluindo desbloqueio de marcos únicos, remoção de ações concluídas e respostas/observações de reuniões anteriores.
 */
export function removePersonHistoryItems(params: {
  stakeId: string;
  unitId: string;
  personId: string;
  items: PersonHistoryTopicItem[];
  user?: User | null;
}): {
  removedCount: number;
  removedMilestoneFields: Array<keyof MemberCovenantProgress>;
  removedWardFriends: boolean;
  removedSavedNote: boolean;
} {
  requireActiveStake(params.stakeId);
  if (params.user && !canUserEditUnitMissionaryCoordination(params.user, params.stakeId, params.unitId)) {
    throw new Error('Você não tem permissão para alterar registros desta unidade.');
  }

  const existingMember =
    db.getMemberForUnit(params.personId, params.unitId) || db.getMember(params.personId);
  if (!existingMember || existingMember.unitId !== params.unitId) {
    throw new Error('Membro não encontrado nesta unidade.');
  }

  const nowIso = new Date().toISOString();
  const updatedMember: Member = {
    ...existingMember,
  };
  const updatedProgress: MemberCovenantProgress = {
    ...(existingMember.covenantProgress || {}),
    ...(existingMember.covenantProgress?.milestoneCompletedAt
      ? { milestoneCompletedAt: { ...existingMember.covenantProgress.milestoneCompletedAt } }
      : {}),
  };

  let memberChanged = false;
  let removedCount = 0;
  const removedMilestoneFields: Array<keyof MemberCovenantProgress> = [];
  let removedWardFriends = false;
  let removedSavedNote = false;
  const modifiedMeetings = new Map<string, MissionaryCoordinationMeeting>();

  const getMutableMeeting = (meetingId: string): MissionaryCoordinationMeeting | undefined => {
    if (modifiedMeetings.has(meetingId)) return modifiedMeetings.get(meetingId);
    const found = db.getMissionaryCoordinationMeeting(meetingId);
    if (!found || found.unitId !== params.unitId || found.stakeId !== params.stakeId) {
      return undefined;
    }
    const cloned: MissionaryCoordinationMeeting = {
      ...found,
      discussions: (found.discussions || []).map(d => ({
        ...d,
        answers: { ...(d.answers || {}) },
        ...(d.covenantProgressPatch
          ? { covenantProgressPatch: { ...d.covenantProgressPatch } }
          : {}),
      })),
    };
    modifiedMeetings.set(meetingId, cloned);
    return cloned;
  };

  for (const item of params.items) {
    if (item.removable === false || !item.sourceRef) continue;
    const ref = item.sourceRef;

    if (ref.milestoneField) {
      const field = ref.milestoneField;
      let fieldRemoved = false;

      if ((updatedProgress as Record<string, unknown>)[field] !== undefined) {
        delete (updatedProgress as Record<string, unknown>)[field];
        fieldRemoved = true;
      }

      if (updatedProgress.milestoneCompletedAt) {
        const keyAsOneTime = field as OneTimeCovenantMilestoneKey;
        if (updatedProgress.milestoneCompletedAt[keyAsOneTime] !== undefined) {
          delete updatedProgress.milestoneCompletedAt[keyAsOneTime];
          fieldRemoved = true;
        }
        if (Object.keys(updatedProgress.milestoneCompletedAt).length === 0) {
          delete updatedProgress.milestoneCompletedAt;
        }
      }

      if (field === 'ministeringStatus' && updatedProgress.ministeringNames !== undefined) {
        delete updatedProgress.ministeringNames;
        fieldRemoved = true;
      }

      if (field === 'callingProgressStatus' && updatedProgress.callingAssignmentDetail !== undefined) {
        delete updatedProgress.callingAssignmentDetail;
        fieldRemoved = true;
      }

      if (field === 'aaronicPriesthoodStatus' && updatedMember.gender === 'M') {
        if (updatedMember.hasAaronicPriesthood || updatedMember.aaronicPriesthoodDate) {
          updatedMember.hasAaronicPriesthood = false;
          delete updatedMember.aaronicPriesthoodDate;
          fieldRemoved = true;
        }
      }

      if (!removedMilestoneFields.includes(field)) {
        removedMilestoneFields.push(field);
      }
      if (fieldRemoved) {
        memberChanged = true;
        removedCount++;
      }
      continue;
    }

    if (ref.isWardFriends) {
      if (updatedProgress.wardFriends !== undefined) {
        delete updatedProgress.wardFriends;
        memberChanged = true;
        removedCount++;
      }
      removedWardFriends = true;
      continue;
    }

    if (ref.isSavedNote) {
      let noteRemoved = false;
      const removedText = (updatedProgress.coordinationNotes || item.label || '').trim().toLowerCase();
      if (updatedProgress.coordinationNotes !== undefined) {
        delete updatedProgress.coordinationNotes;
        noteRemoved = true;
      }
      if (updatedProgress.coordinationNotesUpdatedAt !== undefined) {
        delete updatedProgress.coordinationNotesUpdatedAt;
        noteRemoved = true;
      }
      if (removedText) {
        for (const m of db.getMissionaryCoordinationMeetings(params.stakeId)) {
          if (m.unitId !== params.unitId) continue;
          const hasMatchingNote = (m.discussions || []).some(
            d => d.personId === params.personId && d.notes?.trim().toLowerCase() === removedText
          );
          if (!hasMatchingNote) continue;
          const mutable = getMutableMeeting(m.id);
          const mutableDisc = mutable?.discussions?.find(d => d.personId === params.personId);
          if (mutableDisc && mutableDisc.notes?.trim().toLowerCase() === removedText) {
            mutableDisc.notes = undefined;
          }
        }
      }
      if (noteRemoved) {
        memberChanged = true;
        removedCount++;
      }
      removedSavedNote = true;
      continue;
    }

    if (ref.actionId) {
      const action = db.getMissionaryAction(ref.actionId);
      if (
        action &&
        action.stakeId === params.stakeId &&
        action.unitId === params.unitId &&
        action.relatedPersonId === params.personId
      ) {
        db.deleteMissionaryAction(action.id);
        removedCount++;
      }
      continue;
    }

    if (ref.meetingId) {
      const meeting = getMutableMeeting(ref.meetingId);
      if (!meeting) continue;
      const disc = (meeting.discussions || []).find(d => d.personId === params.personId);
      if (!disc) continue;

      if (ref.questionKey) {
        if (disc.answers && Object.prototype.hasOwnProperty.call(disc.answers, ref.questionKey)) {
          delete disc.answers[ref.questionKey];
          removedCount++;
        }
      } else if (disc.notes !== undefined) {
        const removedMeetingNote = disc.notes.trim().toLowerCase();
        disc.notes = undefined;
        if (
          removedMeetingNote &&
          updatedProgress.coordinationNotes?.trim().toLowerCase() === removedMeetingNote
        ) {
          delete updatedProgress.coordinationNotes;
          delete updatedProgress.coordinationNotesUpdatedAt;
          memberChanged = true;
          removedSavedNote = true;
        }
        removedCount++;
      }
    }
  }

  for (const meeting of modifiedMeetings.values()) {
    db.saveMissionaryCoordinationMeeting({
      ...meeting,
      updatedAt: nowIso,
    });
  }

  if (memberChanged) {
    updatedProgress.updatedAt = nowIso;
    updatedMember.covenantProgress = updatedProgress;
    updatedMember.updatedAt = nowIso;
    db.saveMemberForUnit(updatedMember, params.unitId, { missionaryFieldsOnly: true });
  }

  return {
    removedCount,
    removedMilestoneFields,
    removedWardFriends,
    removedSavedNote,
  };
}
