'use client';

import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  BackButton,
  ConfirmDialog,
  EmptyState,
  PrimaryButton,
  RouteLoadingView,
  SecondaryButton,
  StatusChip,
  StepTransition,
  hasActiveBottomSheet,
  toast,
} from '@/components/design-system';
import { useSafeAuth } from '@/components/auth-provider';
import { useDbSubscribe } from '@/lib/hooks/useDbSubscribe';
import {
  getGuidedMeetingData,
  saveGuidedMeeting,
  discardGuidedMeetingDraft,
  removePersonHistoryItems,
  resolveEffectiveCovenantProgress,
  type GuidedMeetingInitialData,
  type GuidedMeetingSubmitPayload,
  type GuidedEligiblePerson,
  type PersonHistoryTopicItem,
} from '@/lib/services/missionary-guided-service';
import { getUserMissionaryPermissions } from '@/lib/services/stake-mission-coordination';
import type {
  MemberCovenantProgress,
  MemberWardFriend,
  MissionaryCoordinationAction,
  MissionaryGeneralTopics,
  MissionaryMeetingParticipant,
  MissionaryPersonDiscussion,
  Unit,
} from '@/lib/types';
import { db } from '@/lib/storage';
import { formatLocalDate } from '@/lib/attendance-utils';

import {
  MissionaryMeetingStepper,
  GUIDED_MEETING_STEPS,
} from '@/components/stake/missionary/guided-meeting/missionary-meeting-stepper';
import { MissionaryInfoSection } from '@/components/stake/missionary/guided-meeting/missionary-info-section';
import {
  MissionaryActionsReviewSection,
  type ActionReviewUpdate,
} from '@/components/stake/missionary/guided-meeting/missionary-actions-review-section';
import { MissionaryFriendsSection } from '@/components/stake/missionary/guided-meeting/missionary-friends-section';
import { MissionaryRecentConvertsSection } from '@/components/stake/missionary/guided-meeting/missionary-recent-converts-section';
import { MissionaryReturningMembersSection } from '@/components/stake/missionary/guided-meeting/missionary-returning-members-section';
import { MissionaryGeneralTopicsSection } from '@/components/stake/missionary/guided-meeting/missionary-general-topics-section';
import { MissionarySummarySection } from '@/components/stake/missionary/guided-meeting/missionary-summary-section';
import { MissionaryActionDialog } from '@/components/stake/missionary/guided-meeting/missionary-action-dialog';
import { AddFriendDialog } from '@/components/stake/missionary/guided-meeting/add-friend-dialog';
import { MissionaryQuickGuideSheet } from '@/components/stake/missionary/guided-meeting/missionary-quick-guide-sheet';

export interface MissionaryGuidedMeetingViewProps {
  scopeMode: 'estaca' | 'unidade';
  stakeId: string;
  fixedUnitId?: string;
  basePath: string;
}

export function MissionaryGuidedMeetingView({
  scopeMode,
  stakeId,
  fixedUnitId,
  basePath,
}: MissionaryGuidedMeetingViewProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useSafeAuth();
  const dbTick = useDbSubscribe();

  const [mounted, setMounted] = useState(false);
  const paramUnitId = searchParams.get('unitId') || searchParams.get('unidade');
  const paramMeetingId = searchParams.get('meetingId');
  const paramStep = searchParams.get('step');
  const paramPersonId = searchParams.get('personId');
  const paramModeNew = searchParams.get('mode') === 'new';

  const [currentStepId, setCurrentStepId] = useState<string>(
    paramStep && GUIDED_MEETING_STEPS.some(s => s.id === paramStep) ? paramStep : 'info'
  );
  const [stepDirection, setStepDirection] = useState<'forward' | 'backward'>('forward');

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (paramStep && GUIDED_MEETING_STEPS.some(s => s.id === paramStep)) {
      setCurrentStepId(paramStep);
    }
  }, [paramStep]);

  // Permissões e unidades elegíveis
  const permissions = useMemo(() => {
    void dbTick;
    if (!mounted || !stakeId) return { canViewAll: true, canEditAll: true, editableUnitIds: [] };
    return getUserMissionaryPermissions(user || null, stakeId);
  }, [mounted, stakeId, user, dbTick]);

  const availableUnits: Unit[] = useMemo(() => {
    void dbTick;
    if (!mounted || !stakeId) return [];
    const all = db.getUnitsByStake(stakeId).filter(u => u.active !== false);
    if (scopeMode === 'unidade') {
      return fixedUnitId ? all.filter(u => u.id === fixedUnitId) : [];
    }
    if (permissions.canEditAll) return all;
    return all.filter(u => permissions.editableUnitIds.includes(u.id));
  }, [mounted, stakeId, scopeMode, fixedUnitId, permissions, dbTick]);

  // Unidade Selecionada
  const [selectedUnitId, setSelectedUnitId] = useState<string>('');
  const [pendingUnitSwitchId, setPendingUnitSwitchId] = useState<string | null>(null);

  const unauthorizedUnitRequest = Boolean(
    mounted &&
      (scopeMode === 'unidade'
        ? !fixedUnitId || (paramUnitId && paramUnitId !== fixedUnitId)
        : user &&
          (availableUnits.length === 0 ||
            (paramUnitId && !availableUnits.some(u => u.id === paramUnitId))))
  );

  useEffect(() => {
    if (unauthorizedUnitRequest) {
      setSelectedUnitId('');
      return;
    }
    if (scopeMode === 'unidade' && fixedUnitId) {
      setSelectedUnitId(fixedUnitId);
      return;
    }
    if (paramUnitId && availableUnits.some(u => u.id === paramUnitId)) {
      setSelectedUnitId(paramUnitId);
    } else if (availableUnits.length > 0 && !selectedUnitId) {
      setSelectedUnitId(availableUnits[0].id);
    }
  }, [scopeMode, fixedUnitId, paramUnitId, availableUnits, selectedUnitId, unauthorizedUnitRequest]);

  // Carrega dados iniciais da unidade
  const [initialData, setInitialData] = useState<GuidedMeetingInitialData | null>(null);
  const [currentMeetingId, setCurrentMeetingId] = useState<string | undefined>(paramMeetingId || undefined);
  const [loadedMeetingIsDraft, setLoadedMeetingIsDraft] = useState<boolean>(true);
  const [selectedPersonOverride, setSelectedPersonOverride] = useState<string | null>(paramPersonId);

  useEffect(() => {
    if (paramPersonId) {
      setSelectedPersonOverride(paramPersonId);
    }
  }, [paramPersonId]);

  // Estados do Formulário
  const [meetingDate, setMeetingDate] = useState('');
  const [meetingTime, setMeetingTime] = useState('');
  const [meetingFormat, setMeetingFormat] = useState<'presencial' | 'online'>('presencial');
  const [meetingLocationOrLink, setMeetingLocationOrLink] = useState('');
  const [participants, setParticipants] = useState<MissionaryMeetingParticipant[]>([]);
  const [reviewUpdates, setReviewUpdates] = useState<Record<string, ActionReviewUpdate>>({});
  const [discussions, setDiscussions] = useState<Record<string, MissionaryPersonDiscussion>>({});
  const [newActions, setNewActions] = useState<
    Array<Omit<MissionaryCoordinationAction, 'id' | 'stakeId' | 'unitId' | 'createdAt' | 'updatedAt'> & { id?: string }>
  >([]);
  const [generalTopics, setGeneralTopics] = useState<MissionaryGeneralTopics>({});
  const [generalNotes, setGeneralNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [visitedStepIds, setVisitedStepIds] = useState<string[]>(['info']);

  // Proteção contra saída acidental (Dirty Checking)
  const [isDirty, setIsDirty] = useState(false);
  const [showExitConfirmDialog, setShowExitConfirmDialog] = useState(false);
  const [pendingExitPath, setPendingExitPath] = useState<string | null>(null);

  // Modais de Diálogo
  const [isActionDialogOpen, setIsActionDialogOpen] = useState(false);
  const [actionDialogInitialData, setActionDialogInitialData] = useState<Partial<MissionaryCoordinationAction> | null>(
    null
  );
  const [isAddFriendOpen, setIsAddFriendOpen] = useState(false);
  const [isDiscardConfirmOpen, setIsDiscardConfirmOpen] = useState(false);
  const [isQuickGuideOpen, setIsQuickGuideOpen] = useState(false);
  const isQuickGuideOpenRef = useRef(false);

  useEffect(() => {
    isQuickGuideOpenRef.current = isQuickGuideOpen;
  }, [isQuickGuideOpen]);

  // Rastreia etapas visitadas para o stepper
  useEffect(() => {
    if (currentStepId) {
      setVisitedStepIds(prev => (prev.includes(currentStepId) ? prev : [...prev, currentStepId]));
    }
  }, [currentStepId]);

  // Carrega dados ao trocar unidade ou id da reunião
  useEffect(() => {
    if (!stakeId || !selectedUnitId) return;

    try {
      const data = getGuidedMeetingData(stakeId, selectedUnitId, paramMeetingId || undefined, user);
      setInitialData(data);

      const shouldLoadExisting = Boolean(data.existingDraft && (paramMeetingId || !paramModeNew));

      if (shouldLoadExisting && data.existingDraft) {
        const draft = data.existingDraft;
        setCurrentMeetingId(draft.id);
        setLoadedMeetingIsDraft(Boolean(draft.isDraft));
        setMeetingDate(draft.date);
        setMeetingTime(draft.time || data.defaultTime);
        setMeetingFormat(draft.format);
        setMeetingLocationOrLink(draft.onlineLink || draft.location || data.defaultLocationOrLink);
        setParticipants(draft.participants || data.suggestedParticipants);

        if (draft.reviewedActionUpdates) {
          const map: Record<string, ActionReviewUpdate> = {};
          for (const u of draft.reviewedActionUpdates) {
            map[u.actionId] = u;
          }
          setReviewUpdates(map);
        } else {
          setReviewUpdates({});
        }

        if (draft.discussions) {
          const discMap: Record<string, MissionaryPersonDiscussion> = {};
          for (const d of draft.discussions) {
            discMap[d.personId] = d;
          }
          setDiscussions(discMap);
        } else {
          setDiscussions({});
        }

        setGeneralTopics(draft.generalTopics || {});

        if (data.existingDraftActions && data.existingDraftActions.length > 0) {
          setNewActions(data.existingDraftActions);
        } else {
          setNewActions([]);
        }

        setGeneralNotes(draft.notes || '');
      } else {
        setCurrentMeetingId(undefined);
        setLoadedMeetingIsDraft(true);
        setMeetingDate(data.defaultDate);
        setMeetingTime(data.defaultTime);
        setMeetingFormat(data.defaultFormat);
        setMeetingLocationOrLink(data.defaultLocationOrLink);
        setParticipants(data.suggestedParticipants);
        setReviewUpdates({});
        setDiscussions({});
        setNewActions([]);
        setGeneralTopics({});
        setGeneralNotes('');
      }
      setIsDirty(false);
    } catch (err: any) {
      toast.error(err.message || 'Erro ao carregar dados da reunião.');
    }
  }, [stakeId, selectedUnitId, paramMeetingId, paramModeNew, user]);

  // Listener para BeforeUnload
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
        return '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  // Tratamento do botão Voltar do navegador / celular Android
  useEffect(() => {
    if (!isDirty) return;

    const handlePopState = () => {
      if (isQuickGuideOpenRef.current || hasActiveBottomSheet()) return;
      if (isDirty) {
        window.history.pushState(null, '', window.location.href);
        setPendingExitPath(basePath);
        setShowExitConfirmDialog(true);
      }
    };

    window.history.pushState(null, '', window.location.href);
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [isDirty, basePath]);

  const handleUpdateActionReview = useCallback((actionId: string, update: Partial<ActionReviewUpdate>) => {
    setIsDirty(true);
    setReviewUpdates(prev => {
      const existing = prev[actionId] || {
        actionId,
        status: 'planned',
      };
      return {
        ...prev,
        [actionId]: {
          ...existing,
          ...update,
        },
      };
    });
  }, []);

  const handleUpdateDiscussion = useCallback(
    (
      personId: string,
      personName: string,
      category: 'amigo' | 'novo_membro' | 'retornando',
      questionKey: string,
      answerValue: string
    ) => {
      setIsDirty(true);
      setDiscussions(prev => {
        const current = prev[personId] || {
          personId,
          personName,
          category,
          answers: {},
        };

        const isAlreadySelected = current.answers?.[questionKey] === answerValue;
        const updatedAnswers = { ...current.answers };

        if (isAlreadySelected || !answerValue) {
          delete updatedAnswers[questionKey];
        } else {
          updatedAnswers[questionKey] = answerValue;
        }

        const remainingKeys = Object.keys(updatedAnswers).filter(k => Boolean(updatedAnswers[k]?.trim()));
        const hasPatch =
          current.covenantProgressPatch && Object.keys(current.covenantProgressPatch).length > 0;
        const hasFriendUpdates = Boolean(current.friendUpdates);
        if (remainingKeys.length === 0 && !current.notes?.trim() && !hasPatch && !hasFriendUpdates) {
          const next = { ...prev };
          delete next[personId];
          return next;
        }

        return {
          ...prev,
          [personId]: {
            ...current,
            answers: updatedAnswers,
          },
        };
      });
    },
    []
  );

  const handleUpdateMilestone = useCallback(
    (
      personId: string,
      personName: string,
      category: 'amigo' | 'novo_membro' | 'retornando',
      field: keyof MemberCovenantProgress,
      value: string | undefined
    ) => {
      setIsDirty(true);
      const savedPerson = [
        ...(initialData?.friends || []),
        ...(initialData?.recentConverts || []),
        ...(initialData?.secondYearConverts || []),
        ...(initialData?.returningMembers || []),
      ].find(p => p.id === personId);
      const hadSavedValue = Boolean(
        savedPerson?.covenantProgress &&
          (savedPerson.covenantProgress as Record<string, unknown>)[field]
      );

      setDiscussions(prev => {
        const current = prev[personId] || {
          personId,
          personName,
          category,
          answers: {},
        };

        const patch: Record<string, unknown> = {
          ...(current.covenantProgressPatch || {}),
        };

        if (value === undefined || value === '') {
          if (hadSavedValue) {
            patch[field] = '';
          } else {
            delete patch[field];
          }
        } else {
          patch[field] = value;
        }

        const remainingKeys = Object.keys(current.answers || {}).filter(k =>
          Boolean(current.answers?.[k]?.trim())
        );
        const hasPatch = Object.keys(patch).length > 0;
        const hasFriendUpdates = Boolean(current.friendUpdates);
        if (remainingKeys.length === 0 && !current.notes?.trim() && !hasPatch && !hasFriendUpdates) {
          const next = { ...prev };
          delete next[personId];
          return next;
        }

        return {
          ...prev,
          [personId]: {
            ...current,
            covenantProgressPatch: patch as MissionaryPersonDiscussion['covenantProgressPatch'],
          },
        };
      });
    },
    [initialData]
  );

  const handleUpdateFriendInfo = useCallback(
    (
      personId: string,
      personName: string,
      updates: { beingTaughtByMissionaries?: boolean; targetBaptismDate?: string }
    ) => {
      setIsDirty(true);
      setDiscussions(prev => {
        const current = prev[personId] || {
          personId,
          personName,
          category: 'amigo' as const,
          answers: {},
        };

        return {
          ...prev,
          [personId]: {
            ...current,
            friendUpdates: {
              ...(current.friendUpdates || {}),
              ...updates,
            },
          },
        };
      });
    },
    []
  );

  const handleUpdateDiscussionNotes = useCallback(
    (
      personId: string,
      personName: string,
      category: 'amigo' | 'novo_membro' | 'retornando',
      notesValue: string
    ) => {
      setIsDirty(true);
      const savedPerson = [
        ...(initialData?.friends || []),
        ...(initialData?.recentConverts || []),
        ...(initialData?.secondYearConverts || []),
        ...(initialData?.returningMembers || []),
      ].find(p => p.id === personId);
      const hadSavedNote = Boolean(savedPerson?.covenantProgress?.coordinationNotes?.trim());

      setDiscussions(prev => {
        const current = prev[personId] || {
          personId,
          personName,
          category,
          answers: {},
        };

        const remainingKeys = Object.keys(current.answers || {}).filter(k =>
          Boolean(current.answers?.[k]?.trim())
        );
        const hasPatch =
          current.covenantProgressPatch && Object.keys(current.covenantProgressPatch).length > 0;
        const hasFriendUpdates = Boolean(current.friendUpdates);
        if (
          remainingKeys.length === 0 &&
          !notesValue.trim() &&
          !hadSavedNote &&
          !hasPatch &&
          !hasFriendUpdates
        ) {
          const next = { ...prev };
          delete next[personId];
          return next;
        }

        return {
          ...prev,
          [personId]: {
            ...current,
            notes: notesValue,
          },
        };
      });
    },
    [initialData]
  );

  const handleUpdateWardFriends = useCallback(
    (
      personId: string,
      personName: string,
      category: 'amigo' | 'novo_membro' | 'retornando',
      friends: MemberWardFriend[]
    ) => {
      setIsDirty(true);
      const savedPerson = [
        ...(initialData?.friends || []),
        ...(initialData?.recentConverts || []),
        ...(initialData?.secondYearConverts || []),
        ...(initialData?.returningMembers || []),
      ].find(p => p.id === personId);
      const hadSavedFriends = Boolean(savedPerson?.covenantProgress?.wardFriends?.length);
      const cleanFriends = friends
        .filter(f => f && f.name && f.name.trim())
        .map(f => ({ ...(f.memberId ? { memberId: f.memberId } : {}), name: f.name.trim() }));

      setDiscussions(prev => {
        const current = prev[personId] || {
          personId,
          personName,
          category,
          answers: {},
        };

        const patch: Record<string, unknown> = {
          ...(current.covenantProgressPatch || {}),
        };

        if (cleanFriends.length === 0) {
          if (hadSavedFriends) {
            patch.wardFriends = null;
          } else {
            delete patch.wardFriends;
          }
        } else {
          patch.wardFriends = cleanFriends;
        }

        const remainingKeys = Object.keys(current.answers || {}).filter(k =>
          Boolean(current.answers?.[k]?.trim())
        );
        const hasPatch = Object.keys(patch).length > 0;
        const hasFriendUpdates = Boolean(current.friendUpdates);
        if (remainingKeys.length === 0 && current.notes === undefined && !hasPatch && !hasFriendUpdates) {
          const next = { ...prev };
          delete next[personId];
          return next;
        }

        return {
          ...prev,
          [personId]: {
            ...current,
            covenantProgressPatch: patch as MissionaryPersonDiscussion['covenantProgressPatch'],
          },
        };
      });
    },
    [initialData]
  );

  const handleRemovePersonHistoryItems = useCallback(
    (personId: string, items: PersonHistoryTopicItem[]) => {
      if (!selectedUnitId || items.length === 0) return;
      try {
        const result = removePersonHistoryItems({
          stakeId,
          unitId: selectedUnitId,
          personId,
          items,
          user,
        });

        const removedQuestionKeys = new Set(
          items.map(i => i.sourceRef?.questionKey).filter((k): k is string => Boolean(k))
        );

        setDiscussions(prev => {
          const current = prev[personId];
          if (!current) return prev;

          const nextAnswers = { ...(current.answers || {}) };
          for (const qKey of removedQuestionKeys) {
            delete nextAnswers[qKey];
          }

          const nextPatch: Record<string, unknown> = {
            ...(current.covenantProgressPatch || {}),
          };
          for (const field of result.removedMilestoneFields) {
            delete nextPatch[field];
            if (field === 'ministeringStatus') {
              delete nextPatch.ministeringNames;
            }
            if (field === 'callingProgressStatus') {
              delete nextPatch.callingAssignmentDetail;
            }
          }
          if (result.removedWardFriends) {
            delete nextPatch.wardFriends;
          }

          const nextNotes = result.removedSavedNote ? undefined : current.notes;
          const remainingAnswers = Object.keys(nextAnswers).filter(k =>
            Boolean(nextAnswers[k]?.trim())
          );
          const hasPatch = Object.keys(nextPatch).length > 0;
          const hasFriendUpdates = Boolean(current.friendUpdates);

          if (
            remainingAnswers.length === 0 &&
            nextNotes === undefined &&
            !hasPatch &&
            !hasFriendUpdates
          ) {
            const next = { ...prev };
            delete next[personId];
            return next;
          }

          return {
            ...prev,
            [personId]: {
              ...current,
              answers: nextAnswers,
              notes: nextNotes,
              covenantProgressPatch:
                nextPatch as MissionaryPersonDiscussion['covenantProgressPatch'],
            },
          };
        });

        const freshData = getGuidedMeetingData(stakeId, selectedUnitId, currentMeetingId, user);
        setInitialData(freshData);

        if (result.removedCount > 0) {
          toast.success(
            `${result.removedCount} ${
              result.removedCount === 1
                ? 'registro retirado do histórico.'
                : 'registros retirados do histórico.'
            }`
          );
        }
      } catch (err: any) {
        toast.error(err?.message || 'Não foi possível atualizar o histórico.');
      }
    },
    [stakeId, selectedUnitId, currentMeetingId, user]
  );

  const handleOpenActionDialog = (initial?: Partial<MissionaryCoordinationAction>) => {
    setActionDialogInitialData(initial || null);
    setIsActionDialogOpen(true);
  };

  const handleSaveActionFromDialog = (
    actionData: Omit<MissionaryCoordinationAction, 'id' | 'stakeId' | 'unitId' | 'createdAt' | 'updatedAt'> & {
      id?: string;
    }
  ) => {
    setIsDirty(true);
    const isPendingReviewAction = Boolean(
      actionData.id && initialData?.pendingActions?.some(a => a.id === actionData.id)
    );
    if (isPendingReviewAction && actionData.id) {
      handleUpdateActionReview(actionData.id, {
        actionId: actionData.id,
        what: actionData.what,
        who: actionData.who,
        whoId: actionData.whoId,
        when: actionData.when,
      });
      return;
    }

    setNewActions(prev => {
      if (actionData.id) {
        const index = prev.findIndex(a => a.id === actionData.id);
        if (index >= 0) {
          const updated = [...prev];
          updated[index] = { ...updated[index], ...actionData };
          return updated;
        }
      }
      return [...prev, actionData];
    });
  };

  const handleDeleteAction = useCallback((actionId: string) => {
    setIsDirty(true);
    setNewActions(prev => prev.filter(a => a.id !== actionId));
    toast.success('Designação removida da sessão.');
  }, []);

  const handleFriendCreated = (newFriend: GuidedEligiblePerson) => {
    setInitialData(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        friends: [...prev.friends, newFriend].sort((a, b) => a.fullName.localeCompare(b.fullName, 'pt-BR')),
      };
    });
    setIsDirty(true);
  };

  const createdActionsByPerson = useMemo(() => {
    const map: Record<string, MissionaryCoordinationAction[]> = {};
    for (const act of newActions) {
      if (act.relatedPersonId) {
        if (!map[act.relatedPersonId]) map[act.relatedPersonId] = [];
        map[act.relatedPersonId].push(act as any);
      }
    }
    return map;
  }, [newActions]);

  const pendingActionsByPerson = useMemo(() => {
    const map: Record<string, MissionaryCoordinationAction[]> = {};
    for (const act of initialData?.pendingActions || []) {
      if (act.status === 'completed') continue;
      if (act.relatedPersonId) {
        if (!map[act.relatedPersonId]) map[act.relatedPersonId] = [];
        map[act.relatedPersonId].push(act);
      }
    }
    return map;
  }, [initialData?.pendingActions]);

  const allEligiblePeople = useMemo(() => {
    if (!initialData) return [];
    return [
      ...initialData.friends,
      ...initialData.recentConverts,
      ...initialData.secondYearConverts,
      ...initialData.returningMembers,
    ];
  }, [initialData]);

  const effectiveProgressByPerson = useMemo(() => {
    const map: Record<string, MemberCovenantProgress> = {};
    for (const person of allEligiblePeople) {
      map[person.id] = resolveEffectiveCovenantProgress(
        person.covenantProgress,
        discussions[person.id]?.covenantProgressPatch
      );
    }
    return map;
  }, [allEligiblePeople, discussions]);

  const badgeCounts = useMemo(() => {
    return {
      review: initialData?.pendingActions.length || 0,
      friends: initialData?.friends.length || 0,
      converts: (initialData?.recentConverts.length || 0) + (initialData?.secondYearConverts.length || 0),
      returning: initialData?.returningMembers.length || 0,
      summary: newActions.length,
    };
  }, [initialData, newActions]);

  const prepareSubmitPayload = (isDraft: boolean): GuidedMeetingSubmitPayload => {
    if (!stakeId || !selectedUnitId) {
      throw new Error('Unidade e Estaca obrigatórias.');
    }

    const reviewedList: ActionReviewUpdate[] = Object.values(reviewUpdates);

    return {
      meetingId: currentMeetingId || paramMeetingId || undefined,
      stakeId,
      unitId: selectedUnitId,
      date: meetingDate || formatLocalDate(new Date()),
      time: meetingTime,
      format: meetingFormat,
      location: meetingFormat === 'presencial' ? meetingLocationOrLink : undefined,
      onlineLink: meetingFormat === 'online' ? meetingLocationOrLink : undefined,
      notes: generalNotes,
      isDraft,
      participants,
      reviewedActions: reviewedList,
      discussions: Object.values(discussions),
      newActions,
      generalTopics,
    };
  };

  const handleSaveMeetingState = (options?: { silent?: boolean; keepFinalized?: boolean }) => {
    setIsSaving(true);
    try {
      const isFinalizedMode = Boolean(currentMeetingId && !loadedMeetingIsDraft);
      const asDraft = options?.keepFinalized !== undefined ? !options.keepFinalized : !isFinalizedMode;
      const payload = prepareSubmitPayload(asDraft);
      const saved = saveGuidedMeeting(payload, user);
      setCurrentMeetingId(saved.id);
      setLoadedMeetingIsDraft(Boolean(saved.isDraft));
      window.history.replaceState(
        null,
        '',
        `${basePath}/reuniao?unitId=${selectedUnitId}&meetingId=${saved.id}`
      );
      setIsDirty(false);
      if (!options?.silent) {
        toast.success(
          asDraft
            ? 'Rascunho da reunião salvo com sucesso.'
            : 'Alterações da reunião atualizadas com sucesso.'
        );
      }
      return saved;
    } catch (err: any) {
      if (!options?.silent) {
        toast.error(err.message || 'Erro ao salvar reunião.');
      }
      return null;
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveDraft = (options?: { silent?: boolean }) =>
    handleSaveMeetingState({ silent: options?.silent, keepFinalized: false });

  const handleViewPersonHistory = (personId: string) => {
    let meetingIdToPreserve = currentMeetingId;
    if (isDirty) {
      const saved = handleSaveMeetingState({
        silent: true,
        keepFinalized: Boolean(currentMeetingId && !loadedMeetingIsDraft),
      });
      if (saved?.id) {
        meetingIdToPreserve = saved.id;
      }
    }
    const meetingQuery = meetingIdToPreserve ? `&meetingId=${meetingIdToPreserve}` : '';
    const returnUrl = encodeURIComponent(
      `${basePath}/reuniao?unitId=${selectedUnitId}${meetingQuery}&step=${currentStepId}&personId=${personId}`
    );
    const historyUrl = `/unidade/membros/${personId}/historico?unitId=${selectedUnitId}&returnUrl=${returnUrl}`;
    router.push(historyUrl);
  };

  const handleFinalizeMeeting = () => {
    setIsSaving(true);
    try {
      const payload = prepareSubmitPayload(false);
      saveGuidedMeeting(payload, user);
      setIsDirty(false);
      toast.success('Reunião de coordenação missionária finalizada com sucesso!');
      router.push(basePath);
    } catch (err: any) {
      toast.error(err.message || 'Erro ao finalizar reunião.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDiscardDraft = () => {
    if (!stakeId || !currentMeetingId) return;
    try {
      discardGuidedMeetingDraft(stakeId, currentMeetingId, user);
      setIsDirty(false);
      setIsDiscardConfirmOpen(false);
      toast.success('Rascunho descartado com sucesso.');
      router.push(basePath);
    } catch (err: any) {
      toast.error(err.message || 'Erro ao descartar rascunho.');
    }
  };

  const handleRequestBack = () => {
    if (isDirty) {
      setPendingExitPath(basePath);
      setShowExitConfirmDialog(true);
    } else {
      router.push(basePath);
    }
  };

  const handleExitWithoutSaving = () => {
    setIsDirty(false);
    setShowExitConfirmDialog(false);
    router.push(pendingExitPath || basePath);
  };

  const handleSaveAndExit = () => {
    const saved = handleSaveMeetingState({
      keepFinalized: Boolean(currentMeetingId && !loadedMeetingIsDraft),
    });
    if (saved) {
      setShowExitConfirmDialog(false);
      router.push(pendingExitPath || basePath);
    }
  };

  const currentStepIndex = GUIDED_MEETING_STEPS.findIndex(s => s.id === currentStepId);

  const scrollStepTop = () => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });
  };

  const goToStepId = (nextId: string, personId?: string) => {
    if (personId) {
      setSelectedPersonOverride(personId);
    }
    const nextIdx = GUIDED_MEETING_STEPS.findIndex(s => s.id === nextId);
    if (nextIdx >= 0) {
      setStepDirection(nextIdx >= currentStepIndex ? 'forward' : 'backward');
      setCurrentStepId(nextId);
      scrollStepTop();
    }
  };

  const handleJumpToPerson = (
    personId: string,
    category?: MissionaryCoordinationAction['relatedCategory']
  ) => {
    const targetStep =
      category === 'amigo'
        ? 'friends'
        : category === 'novo_membro'
          ? 'converts'
          : 'returning';
    goToStepId(targetStep, personId);
  };

  const handleNextStep = () => {
    if (currentStepIndex < GUIDED_MEETING_STEPS.length - 1) {
      setStepDirection('forward');
      setCurrentStepId(GUIDED_MEETING_STEPS[currentStepIndex + 1].id);
      scrollStepTop();
    }
  };

  const handlePrevStep = () => {
    if (currentStepIndex > 0) {
      setStepDirection('backward');
      setCurrentStepId(GUIDED_MEETING_STEPS[currentStepIndex - 1].id);
      scrollStepTop();
    }
  };

  if (mounted && unauthorizedUnitRequest) {
    return (
      <div className="flex flex-col pb-8 gap-4 w-full max-w-4xl mx-auto">
        <div className="pt-1">
          <BackButton href={basePath} />
        </div>
        <EmptyState
          icon="lock"
          title="Unidade não autorizada"
          description={
            availableUnits.length === 0
              ? 'Você não possui unidades sob sua responsabilidade para lançar reuniões de coordenação missionária.'
              : 'Você só pode lançar ou continuar reuniões de coordenação missionária para a unidade autorizada.'
          }
        />
      </div>
    );
  }

  if (!mounted || !initialData) {
    return (
      <div className="w-full max-w-5xl mx-auto py-4">
        <RouteLoadingView title="Carregando reunião guiada..." variant="detail" />
      </div>
    );
  }

  const isExistingDraft = Boolean(currentMeetingId && loadedMeetingIsDraft);
  const isEditingFinalized = Boolean(currentMeetingId && !loadedMeetingIsDraft);
  const isLastStep = currentStepIndex === GUIDED_MEETING_STEPS.length - 1;

  return (
    <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto" id="guided-meeting-container">
      {/* 1. Cabeçalho Compacto Mobile-First */}
      <header className="space-y-2.5 pt-1 pb-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <BackButton onClick={handleRequestBack} />

          <div className="flex items-center gap-2 flex-wrap justify-end">
            <SecondaryButton
              iconLeft="menu_book"
              onClick={() => setIsQuickGuideOpen(true)}
              className="text-xs min-h-[44px] px-3.5 justify-center shadow-2xs"
              title="Abrir guia rápido de bolso da coordenação"
            >
              <span className="hidden sm:inline">Guia rápido</span>
              <span className="sm:hidden">Guia</span>
            </SecondaryButton>

            {isExistingDraft && (
              <button
                type="button"
                onClick={() => setIsDiscardConfirmOpen(true)}
                className="inline-flex items-center justify-center text-xs min-h-[44px] px-3.5 rounded-xl border border-error-border bg-error-container/60 text-on-error-container hover:bg-error-container font-bold transition cursor-pointer"
                title="Descartar este rascunho de reunião"
              >
                <span className="hidden sm:inline">Descartar rascunho</span>
                <span className="sm:hidden">Descartar</span>
              </button>
            )}

            <SecondaryButton
              iconLeft="save"
              onClick={() =>
                isEditingFinalized
                  ? handleSaveMeetingState({ keepFinalized: true })
                  : handleSaveDraft()
              }
              disabled={isSaving}
              className="text-xs min-h-[44px] px-3.5 justify-center shadow-2xs"
              title={
                isEditingFinalized
                  ? 'Salvar alterações nesta ata registrada'
                  : 'Salvar rascunho da reunião'
              }
            >
              <span className="hidden sm:inline">
                {isEditingFinalized ? 'Salvar alterações' : 'Salvar rascunho'}
              </span>
              <span className="sm:hidden">Salvar</span>
            </SecondaryButton>
          </div>
        </div>

        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <StatusChip size="sm" variant="neutral" label={initialData.unit.name} />
            {isExistingDraft && (
              <StatusChip size="sm" variant="warning" icon="edit_document" label="Rascunho privado em edição" />
            )}
            {isEditingFinalized && (
              <StatusChip size="sm" variant="primary" icon="edit" label="Editando reunião registrada" />
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight mt-1.5 text-primary">
            Coordenação Missionária Guiada
          </h1>
          <p className="text-xs sm:text-sm text-on-surface-variant">
            Etapa {currentStepIndex + 1} de 7:{' '}
            <span className="font-semibold text-on-surface">
              {GUIDED_MEETING_STEPS[currentStepIndex]?.label}
            </span>
          </p>
        </div>
      </header>

      {/* 2. Stepper Horizontal Móvel */}
      <MissionaryMeetingStepper
        currentStepId={currentStepId}
        onSelectStep={goToStepId}
        badgeCounts={badgeCounts}
        visitedStepIds={visitedStepIds}
      />

      {/* 3. Seções Guiadas */}
      <main className="space-y-4">
        <StepTransition stepKey={currentStepId} direction={stepDirection}>
          {currentStepId === 'info' && (
            <MissionaryInfoSection
              unit={initialData.unit}
              availableUnits={availableUnits}
              selectedUnitId={selectedUnitId}
              onSelectUnitId={uId => {
                if (scopeMode === 'unidade' || uId === selectedUnitId) return;
                if (isDirty) {
                  setPendingUnitSwitchId(uId);
                } else {
                  setSelectedUnitId(uId);
                }
              }}
              date={meetingDate}
              onChangeDate={d => {
                setMeetingDate(d);
                setIsDirty(true);
              }}
              time={meetingTime}
              onChangeTime={t => {
                setMeetingTime(t);
                setIsDirty(true);
              }}
              format={meetingFormat}
              onChangeFormat={f => {
                setMeetingFormat(f);
                setIsDirty(true);
              }}
              locationOrLink={meetingLocationOrLink}
              onChangeLocationOrLink={l => {
                setMeetingLocationOrLink(l);
                setIsDirty(true);
              }}
              participants={participants}
              onChangeParticipants={p => {
                setParticipants(p);
                setIsDirty(true);
              }}
              responsibleDirectory={initialData.responsibleDirectory}
            />
          )}

          {currentStepId === 'review' && (
            <MissionaryActionsReviewSection
              lastMeetingSummary={initialData.lastMeetingSummary}
              pendingActions={initialData.pendingActions}
              reviewUpdates={reviewUpdates}
              generalTopics={generalTopics}
              onChangeGeneralTopics={t => {
                setGeneralTopics(t);
                setIsDirty(true);
              }}
              onUpdateActionReview={handleUpdateActionReview}
              onOpenCreateActionDialog={handleOpenActionDialog}
              onJumpToPerson={handleJumpToPerson}
              hasPastMeetings={Boolean(initialData.lastMeetingSummary)}
            />
          )}

          {currentStepId === 'friends' && (
            <MissionaryFriendsSection
              friends={initialData.friends}
              discussions={discussions}
              effectiveProgressByPerson={effectiveProgressByPerson}
              onUpdateDiscussion={handleUpdateDiscussion}
              onUpdateMilestone={handleUpdateMilestone}
              onUpdateFriendInfo={handleUpdateFriendInfo}
              onUpdatePersonNotes={handleUpdateDiscussionNotes}
              onOpenCreateActionDialog={handleOpenActionDialog}
              onDeleteAction={handleDeleteAction}
              createdActionsForPerson={createdActionsByPerson}
              pendingActionsForPerson={pendingActionsByPerson}
              reviewUpdates={reviewUpdates}
              onUpdateActionReview={handleUpdateActionReview}
              onOpenAddFriend={() => setIsAddFriendOpen(true)}
              onViewPersonHistory={handleViewPersonHistory}
              wardMembers={initialData.responsibleDirectory.members}
              onUpdateWardFriends={handleUpdateWardFriends}
              onRemoveHistoryItems={handleRemovePersonHistoryItems}
              initialSelectedPersonId={selectedPersonOverride}
            />
          )}

          {currentStepId === 'converts' && (
            <MissionaryRecentConvertsSection
              recentConverts={initialData.recentConverts}
              secondYearConverts={initialData.secondYearConverts}
              discussions={discussions}
              effectiveProgressByPerson={effectiveProgressByPerson}
              onUpdateDiscussion={handleUpdateDiscussion}
              onUpdateMilestone={handleUpdateMilestone}
              onUpdatePersonNotes={handleUpdateDiscussionNotes}
              onOpenCreateActionDialog={handleOpenActionDialog}
              onDeleteAction={handleDeleteAction}
              createdActionsForPerson={createdActionsByPerson}
              pendingActionsForPerson={pendingActionsByPerson}
              reviewUpdates={reviewUpdates}
              onUpdateActionReview={handleUpdateActionReview}
              onViewPersonHistory={handleViewPersonHistory}
              wardMembers={initialData.responsibleDirectory.members}
              onUpdateWardFriends={handleUpdateWardFriends}
              onRemoveHistoryItems={handleRemovePersonHistoryItems}
              initialSelectedPersonId={selectedPersonOverride}
            />
          )}

          {currentStepId === 'returning' && (
            <MissionaryReturningMembersSection
              returningMembers={initialData.returningMembers}
              discussions={discussions}
              effectiveProgressByPerson={effectiveProgressByPerson}
              onUpdateDiscussion={handleUpdateDiscussion}
              onUpdateMilestone={handleUpdateMilestone}
              onUpdatePersonNotes={handleUpdateDiscussionNotes}
              onOpenCreateActionDialog={handleOpenActionDialog}
              onDeleteAction={handleDeleteAction}
              createdActionsForPerson={createdActionsByPerson}
              pendingActionsForPerson={pendingActionsByPerson}
              reviewUpdates={reviewUpdates}
              onUpdateActionReview={handleUpdateActionReview}
              onViewPersonHistory={handleViewPersonHistory}
              wardMembers={initialData.responsibleDirectory.members}
              onUpdateWardFriends={handleUpdateWardFriends}
              onRemoveHistoryItems={handleRemovePersonHistoryItems}
              initialSelectedPersonId={selectedPersonOverride}
            />
          )}

          {currentStepId === 'topics' && (
            <MissionaryGeneralTopicsSection
              topics={generalTopics}
              onChangeTopics={t => {
                setGeneralTopics(t);
                setIsDirty(true);
              }}
              onOpenCreateActionDialog={handleOpenActionDialog}
            />
          )}

          {currentStepId === 'summary' && (
            <MissionarySummarySection
              unitName={initialData.unit.name}
              meetingDate={meetingDate || initialData.defaultDate}
              meetingTime={meetingTime}
              participants={participants}
              discussions={discussions}
              eligiblePeople={allEligiblePeople}
              reviewedActions={reviewUpdates}
              pendingActionsList={initialData.pendingActions}
              newActions={newActions}
              generalTopics={generalTopics}
              notes={generalNotes}
              onChangeNotes={n => {
                setGeneralNotes(n);
                setIsDirty(true);
              }}
              onSaveDraft={handleSaveDraft}
              onFinalizeMeeting={handleFinalizeMeeting}
              onJumpToStep={goToStepId}
              onEditAction={act => handleOpenActionDialog(act)}
              onDeleteAction={handleDeleteAction}
              onOpenCreateAction={() => handleOpenActionDialog()}
              isSaving={isSaving}
              isEditingFinalized={isEditingFinalized}
            />
          )}
        </StepTransition>
      </main>

      {/* 4. Barra Inferior de Navegação */}
      <footer className="pt-2 flex items-center justify-between gap-3">
        {currentStepIndex > 0 ? (
          <SecondaryButton
            onClick={handlePrevStep}
            iconLeft="arrow_back"
            className="text-xs sm:text-sm min-h-[44px] px-4"
          >
            <span className="hidden sm:inline">
              Anterior: {GUIDED_MEETING_STEPS[currentStepIndex - 1].shortLabel}
            </span>
            <span className="sm:hidden">Voltar etapa</span>
          </SecondaryButton>
        ) : (
          <div />
        )}

        {!isLastStep && (
          <PrimaryButton
            onClick={handleNextStep}
            iconRight="arrow_forward"
            className="text-xs sm:text-sm min-h-[44px] px-5 sm:px-6 font-bold"
          >
            <span>Próximo: {GUIDED_MEETING_STEPS[currentStepIndex + 1].shortLabel}</span>
          </PrimaryButton>
        )}
      </footer>

      {/* Modal de Criação / Edição de Ações */}
      <MissionaryActionDialog
        isOpen={isActionDialogOpen}
        onClose={() => setIsActionDialogOpen(false)}
        onSaveAction={handleSaveActionFromDialog}
        availableParticipants={participants}
        initialData={actionDialogInitialData}
        eligiblePeople={allEligiblePeople}
        responsibleDirectory={initialData.responsibleDirectory}
      />

      {/* Modal Rápido de Adicionar Amigo da Igreja */}
      <AddFriendDialog
        isOpen={isAddFriendOpen}
        onClose={() => setIsAddFriendOpen(false)}
        unitId={selectedUnitId}
        onFriendCreated={handleFriendCreated}
      />

      {/* Confirmação de Troca de Unidade com alterações não salvas */}
      <ConfirmDialog
        isOpen={pendingUnitSwitchId !== null}
        title="Trocar de unidade?"
        description="Você possui alterações não salvas na reunião atual. Ao trocar de unidade, essas alterações não salvas serão descartadas."
        confirmText="Trocar unidade"
        cancelText="Continuar aqui"
        isDestructive
        onConfirm={() => {
          if (pendingUnitSwitchId) {
            setSelectedUnitId(pendingUnitSwitchId);
          }
          setPendingUnitSwitchId(null);
        }}
        onCancel={() => setPendingUnitSwitchId(null)}
      />

      {/* Confirmação de Saída com alterações não salvas */}
      <ConfirmDialog
        isOpen={showExitConfirmDialog}
        title="Sair sem salvar alterações?"
        description="Se sair agora sem salvar, as alterações recentes desta reunião serão descartadas. Deseja descartar e sair ou voltar para salvar?"
        confirmText="Sair sem salvar"
        cancelText="Voltar e salvar"
        isDestructive
        onConfirm={handleExitWithoutSaving}
        onCancel={handleSaveAndExit}
      />

      {/* Confirmação de Descarte de Rascunho */}
      <ConfirmDialog
        isOpen={isDiscardConfirmOpen}
        title="Descartar este rascunho?"
        description="Este rascunho e as designações criadas apenas nesta sessão serão excluídos. Reuniões concluídas anteriores permanecerão intactas."
        confirmText="Confirmar e descartar"
        cancelText="Cancelar"
        isDestructive
        onConfirm={handleDiscardDraft}
        onCancel={() => setIsDiscardConfirmOpen(false)}
      />

      {/* Guia Rápido de Bolso durante a reunião */}
      <MissionaryQuickGuideSheet
        isOpen={isQuickGuideOpen}
        onClose={() => setIsQuickGuideOpen(false)}
      />
    </div>
  );
}
