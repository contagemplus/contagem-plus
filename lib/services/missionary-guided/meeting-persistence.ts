import type {
  CovenantProgressPatch,
  Member,
  MemberCovenantProgress,
  MissionaryCoordinationAction,
  MissionaryCoordinationMeeting,
  OneTimeCovenantMilestoneKey,
  User,
} from '../../types';
import { db } from '../../storage';
import { requireActiveStake } from '../stake-organizations';
import {
  canUserEditUnitMissionaryCoordination,
  getUnitMissionaryLeader,
  getWeekNumberForDate,
  isMissionaryDraftVisibleToUser,
  saveUnitMissionaryWeekStatus,
} from '../stake-mission-coordination';
import { generateId } from '../../utils/id';
import { formatLocalDate } from '../../utils/local-date';
import {
  ONE_TIME_MILESTONE_COMPLETED_VALUES,
  resolveEffectiveCovenantProgress,
} from './eligibility-and-priority';
import { resolveConcreteDueDate } from './suggestions-and-dates';
import type { GuidedMeetingSubmitPayload } from './types';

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

  const weekNumber = getWeekNumberForDate(payload.date, year, month);

  const meetingId = payload.id || payload.meetingId || generateId();
  const existingMeeting =
    payload.id || payload.meetingId ? db.getMissionaryCoordinationMeeting(meetingId) : undefined;

  if (
    existingMeeting?.isDraft &&
    user &&
    !isMissionaryDraftVisibleToUser(existingMeeting, user)
  ) {
    throw new Error('Este rascunho pertence a outra conta e não pode ser editado por você.');
  }

  const leader = getUnitMissionaryLeader(payload.unitId);
  const nowIso = new Date().toISOString();

  // 1. Atualiza as ações revisadas no storage apenas ao finalizar a reunião (rascunho mantém alterações isoladas nele)
  if (!payload.isDraft) {
    for (const rev of payload.reviewedActions) {
      const action = db.getMissionaryAction(rev.actionId);
      if (action) {
        action.status = rev.status;
        action.outcome = rev.outcome;
        if (rev.notes !== undefined) action.notes = rev.notes;
        if (rev.what !== undefined && rev.what.trim()) action.what = rev.what.trim();
        if (rev.who !== undefined && rev.who.trim()) {
          action.who = rev.who.trim();
          if (rev.whoId !== undefined) action.whoId = rev.whoId || undefined;
        }
        if (rev.when !== undefined && rev.when.trim()) {
          const resolvedWhen = resolveConcreteDueDate(rev.when, payload.date);
          action.when = resolvedWhen.displayWhen;
          action.dueDate = resolvedWhen.dueDate;
        }
        action.updatedAt = nowIso;
        if (rev.status === 'completed') {
          action.completedAt = action.completedAt || nowIso;
        } else {
          action.completedAt = undefined;
        }
        db.saveMissionaryAction(action);
      }
    }
  }

  // 2. Salva as novas ações criadas de forma idempotente e preserva IDs existentes
  const hasExistingMeeting = Boolean(payload.id || payload.meetingId);
  const currentDraftActions = hasExistingMeeting
    ? db.getMissionaryActions(payload.stakeId, payload.unitId).filter(a => a.meetingId === meetingId)
    : [];
  const submittedActionIds = new Set<string>();

  const createdActionIds: string[] = [];
  for (const newAct of payload.newActions) {
    const actionId = newAct.id || generateId();
    submittedActionIds.add(actionId);

    const concreteWhen = resolveConcreteDueDate(newAct.when, payload.date);
    const existingAction = db.getMissionaryAction(actionId);

    const action: MissionaryCoordinationAction = {
      ...(existingAction || {}),
      id: actionId,
      stakeId: payload.stakeId,
      unitId: payload.unitId,
      meetingId,
      topicKey: newAct.topicKey || existingAction?.topicKey,
      what: newAct.what,
      who: newAct.who,
      whoId: newAct.whoId,
      how: newAct.how,
      when: concreteWhen.displayWhen,
      dueDate: concreteWhen.dueDate,
      whoFollowsUp: newAct.whoFollowsUp,
      relatedPersonId: newAct.relatedPersonId,
      relatedPersonName: newAct.relatedPersonName,
      relatedCategory: newAct.relatedCategory,
      status: newAct.status || 'planned',
      outcome: newAct.outcome,
      notes: newAct.notes,
      createdAt: existingAction?.createdAt || nowIso,
      updatedAt: nowIso,
    };
    db.saveMissionaryAction(action);
    createdActionIds.push(actionId);
  }

  // Remove ações temporárias do rascunho que foram excluídas pelo usuário durante a edição
  for (const draftAct of currentDraftActions) {
    if (!submittedActionIds.has(draftAct.id)) {
      db.deleteMissionaryAction(draftAct.id);
    }
  }

  // Ao finalizar uma reunião nesta data, remove quaisquer rascunhos da mesma unidade e data (inclusive de outras contas) para evitar duplicações
  if (!payload.isDraft) {
    const conflictingDrafts = db
      .getMissionaryCoordinationMeetings(payload.stakeId)
      .filter(
        m =>
          m.isDraft &&
          m.unitId === payload.unitId &&
          m.date === payload.date &&
          m.id !== meetingId
      );

    for (const conflict of conflictingDrafts) {
      const draftActions = db
        .getMissionaryActions(payload.stakeId, payload.unitId)
        .filter(a => a.meetingId === conflict.id);
      for (const act of draftActions) {
        db.deleteMissionaryAction(act.id);
      }
      db.deleteMissionaryCoordinationMeeting(conflict.id);
    }
  }

  // 3. Atualiza ou cria a reunião
  const remainingDraftIds = new Set(
    db
      .getMissionaryCoordinationMeetings(payload.stakeId)
      .filter(m => m.isDraft && (m.id !== meetingId || Boolean(payload.isDraft)))
      .map(m => m.id)
  );
  const pendingCount = db
    .getMissionaryActions(payload.stakeId, payload.unitId)
    .filter(
      a =>
        !(a.meetingId && remainingDraftIds.has(a.meetingId)) &&
        (a.status === 'planned' ||
          a.status === 'in_progress' ||
          a.status === 'not_completed' ||
          a.status === 'unverified')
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
    createdBy: existingMeeting?.createdBy || user?.username || 'sistema',
    createdByUserId: existingMeeting?.createdByUserId || user?.id,
    createdAt: existingMeeting?.createdAt || nowIso,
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

  // Se a reunião foi finalizada (não é rascunho), marca a semana como realizada e persiste marcos no membro
  if (!payload.isDraft) {
    saveUnitMissionaryWeekStatus(payload.stakeId, payload.unitId, year, month, weekNumber, 'completed', user);

    for (const disc of payload.discussions || []) {
      const hasPatch =
        disc.covenantProgressPatch && Object.keys(disc.covenantProgressPatch).length > 0;
      const hasFriendUpdates =
        disc.friendUpdates &&
        (disc.friendUpdates.beingTaughtByMissionaries !== undefined ||
          disc.friendUpdates.targetBaptismDate !== undefined);
      const hasNotesUpdate = disc.notes !== undefined;

      if (!hasPatch && !hasFriendUpdates && !hasNotesUpdate) continue;

      const existingMember =
        db.getMemberForUnit(disc.personId, payload.unitId) || db.getMember(disc.personId);
      if (!existingMember || existingMember.unitId !== payload.unitId) continue;

      const updatedMember: Member = {
        ...existingMember,
        updatedAt: nowIso,
      };

      if (hasPatch || hasNotesUpdate) {
        const mergedProgress = resolveEffectiveCovenantProgress(
          existingMember.covenantProgress,
          hasPatch ? disc.covenantProgressPatch : undefined
        );

        if (hasNotesUpdate) {
          const cleanNote = (disc.notes || '').trim();
          if (cleanNote) {
            mergedProgress.coordinationNotes = cleanNote;
            mergedProgress.coordinationNotesUpdatedAt = payload.date;
          } else {
            delete mergedProgress.coordinationNotes;
            delete mergedProgress.coordinationNotesUpdatedAt;
          }
        }

        const nextCompletedAt: Partial<Record<OneTimeCovenantMilestoneKey, string>> = {
          ...(existingMember.covenantProgress?.milestoneCompletedAt || {}),
        };
        for (const [field, completedVal] of Object.entries(ONE_TIME_MILESTONE_COMPLETED_VALUES) as Array<
          [OneTimeCovenantMilestoneKey, string]
        >) {
          if (mergedProgress[field] === completedVal) {
            if (!nextCompletedAt[field]) {
              nextCompletedAt[field] = payload.date;
            }
          } else {
            delete nextCompletedAt[field];
          }
        }
        if (Object.keys(nextCompletedAt).length > 0) {
          mergedProgress.milestoneCompletedAt = nextCompletedAt;
        } else {
          delete mergedProgress.milestoneCompletedAt;
        }

        mergedProgress.updatedAt = nowIso;
        updatedMember.covenantProgress = mergedProgress;

        const hasAaronicPatch =
          hasPatch &&
          Object.prototype.hasOwnProperty.call(
            disc.covenantProgressPatch || {},
            'aaronicPriesthoodStatus'
          );
        if (mergedProgress.aaronicPriesthoodStatus === 'ordenado' && updatedMember.gender === 'M') {
          updatedMember.hasAaronicPriesthood = true;
          updatedMember.aaronicPriesthoodDate =
            updatedMember.aaronicPriesthoodDate || payload.date;
        } else if (hasAaronicPatch && updatedMember.gender === 'M') {
          updatedMember.hasAaronicPriesthood = false;
        }
      }

      if (hasFriendUpdates) {
        updatedMember.friendInfo = {
          ...(existingMember.friendInfo || {}),
          ...(disc.friendUpdates!.beingTaughtByMissionaries !== undefined
            ? { beingTaughtByMissionaries: disc.friendUpdates!.beingTaughtByMissionaries }
            : {}),
          ...(disc.friendUpdates!.targetBaptismDate !== undefined
            ? { targetBaptismDate: disc.friendUpdates!.targetBaptismDate || undefined }
            : {}),
        };
      }

      db.saveMemberForUnit(updatedMember, payload.unitId, { missionaryFieldsOnly: true });
    }
  }

  return meeting;
}

/**
 * Descarta um rascunho de reunião guiada, limpando ações temporárias criadas nele
 * e preservando ações e históricos de reuniões anteriores.
 */
export function discardGuidedMeetingDraft(
  stakeId: string,
  meetingId: string,
  user?: User | null
): boolean {
  requireActiveStake(stakeId);

  const meeting = db.getMissionaryCoordinationMeeting(meetingId);
  if (!meeting || meeting.stakeId !== stakeId) {
    throw new Error('Rascunho não encontrado.');
  }

  if (user && !canUserEditUnitMissionaryCoordination(user, stakeId, meeting.unitId)) {
    throw new Error('Você não tem permissão para descartar este rascunho.');
  }

  if (user && meeting.isDraft && !isMissionaryDraftVisibleToUser(meeting, user)) {
    throw new Error('Apenas a conta que iniciou este rascunho pode descartá-lo.');
  }

  if (!meeting.isDraft) {
    throw new Error('Apenas rascunhos podem ser descartados.');
  }

  // Remove apenas as ações criadas especificamente para este rascunho
  const draftActions = db.getMissionaryActions(stakeId, meeting.unitId).filter(a => a.meetingId === meetingId);
  for (const a of draftActions) {
    db.deleteMissionaryAction(a.id);
  }

  // Remove o rascunho da reunião
  db.deleteMissionaryCoordinationMeeting(meetingId);
  return true;
}

/**
 * Retorna as ações pendentes de uma unidade.
 */
export function getPendingMissionaryActions(stakeId: string, unitId: string): MissionaryCoordinationAction[] {
  requireActiveStake(stakeId);
  return db.getMissionaryActions(stakeId, unitId).filter(
    a =>
      a.status === 'planned' ||
      a.status === 'in_progress' ||
      a.status === 'not_completed' ||
      a.status === 'unverified'
  );
}
