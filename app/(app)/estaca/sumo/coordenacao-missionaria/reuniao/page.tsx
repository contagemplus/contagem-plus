'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  BackButton,
  MaterialSymbol,
  PrimaryButton,
  SecondaryButton,
  toast,
} from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { useAuth } from '@/components/auth-provider';
import {
  getGuidedMeetingData,
  saveGuidedMeeting,
  type GuidedMeetingInitialData,
  type GuidedMeetingSubmitPayload,
} from '@/lib/services/missionary-guided-service';
import { getUserMissionaryPermissions } from '@/lib/services/stake-mission-coordination';
import type {
  MissionaryCoordinationAction,
  MissionaryGeneralTopics,
  MissionaryMeetingParticipant,
  MissionaryPersonDiscussion,
  Unit,
} from '@/lib/types';
import { db } from '@/lib/storage';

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

function GuidedMeetingContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { stake } = useStakeScope();
  const { user } = useAuth();

  const [mounted, setMounted] = useState(false);
  const [currentStepId, setCurrentStepId] = useState<string>('info');

  const paramUnitId = searchParams.get('unitId');
  const paramMeetingId = searchParams.get('meetingId');

  useEffect(() => {
    setMounted(true);
  }, []);

  // Permissões e unidades elegíveis
  const permissions = useMemo(() => {
    if (!mounted || !stake?.id) return { canViewAll: true, canEditAll: true, editableUnitIds: [] };
    return getUserMissionaryPermissions(user || null, stake.id);
  }, [mounted, stake?.id, user]);

  const availableUnits: Unit[] = useMemo(() => {
    if (!mounted || !stake?.id) return [];
    const all = db.getUnitsByStake(stake.id).filter(u => u.active !== false);
    if (permissions.canEditAll) return all;
    return all.filter(u => permissions.editableUnitIds.includes(u.id));
  }, [mounted, stake?.id, permissions]);

  // Unidade Selecionada
  const [selectedUnitId, setSelectedUnitId] = useState<string>('');

  useEffect(() => {
    if (paramUnitId && availableUnits.some(u => u.id === paramUnitId)) {
      setSelectedUnitId(paramUnitId);
    } else if (availableUnits.length > 0 && !selectedUnitId) {
      setSelectedUnitId(availableUnits[0].id);
    }
  }, [paramUnitId, availableUnits, selectedUnitId]);

  // Carrega dados iniciais da unidade
  const [initialData, setInitialData] = useState<GuidedMeetingInitialData | null>(null);

  // Estados do Formulário
  const [meetingDate, setMeetingDate] = useState('');
  const [meetingTime, setMeetingTime] = useState('');
  const [meetingFormat, setMeetingFormat] = useState<'presencial' | 'online'>('presencial');
  const [meetingLocationOrLink, setMeetingLocationOrLink] = useState('');
  const [participants, setParticipants] = useState<MissionaryMeetingParticipant[]>([]);
  const [reviewUpdates, setReviewUpdates] = useState<Record<string, ActionReviewUpdate>>({});
  const [discussions, setDiscussions] = useState<Record<string, MissionaryPersonDiscussion>>({});
  const [newActions, setNewActions] = useState<Array<Omit<MissionaryCoordinationAction, 'id' | 'stakeId' | 'unitId' | 'createdAt' | 'updatedAt'>>>([]);
  const [generalTopics, setGeneralTopics] = useState<MissionaryGeneralTopics>({});
  const [generalNotes, setGeneralNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Modal de Ação
  const [isActionDialogOpen, setIsActionDialogOpen] = useState(false);
  const [actionDialogInitialData, setActionDialogInitialData] = useState<Partial<MissionaryCoordinationAction> | null>(null);

  // Carrega dados ao trocar unidade ou id da reunião
  useEffect(() => {
    if (!stake?.id || !selectedUnitId) return;

    try {
      const data = getGuidedMeetingData(stake.id, selectedUnitId, paramMeetingId || undefined, user);
      setInitialData(data);

      if (data.existingDraft) {
        const draft = data.existingDraft;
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
        }

        if (draft.discussions) {
          const discMap: Record<string, MissionaryPersonDiscussion> = {};
          for (const d of draft.discussions) {
            discMap[d.personId] = d;
          }
          setDiscussions(discMap);
        }

        if (draft.generalTopics) {
          setGeneralTopics(draft.generalTopics);
        }

        setGeneralNotes(draft.notes || '');
      } else {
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
    } catch (err: any) {
      toast.error(err.message || 'Erro ao carregar dados da reunião.');
    }
  }, [stake?.id, selectedUnitId, paramMeetingId, user]);

  const handleUpdateActionReview = (actionId: string, update: Partial<ActionReviewUpdate>) => {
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
  };

  const handleUpdateDiscussion = (
    personId: string,
    personName: string,
    category: 'amigo' | 'novo_membro' | 'retornando',
    questionKey: string,
    answerValue: string
  ) => {
    setDiscussions(prev => {
      const current = prev[personId] || {
        personId,
        personName,
        category,
        answers: {},
      };

      return {
        ...prev,
        [personId]: {
          ...current,
          answers: {
            ...current.answers,
            [questionKey]: answerValue,
          },
        },
      };
    });
  };

  const handleOpenActionDialog = (initial?: Partial<MissionaryCoordinationAction>) => {
    setActionDialogInitialData(initial || null);
    setIsActionDialogOpen(true);
  };

  const handleSaveActionFromDialog = (
    actionData: Omit<MissionaryCoordinationAction, 'id' | 'stakeId' | 'unitId' | 'createdAt' | 'updatedAt'>
  ) => {
    setNewActions(prev => [...prev, actionData]);
  };

  // Mapeia ações novas criadas por ID da pessoa relacionada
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

  // Contadores para o Stepper
  const badgeCounts = useMemo(() => {
    return {
      review: initialData?.pendingActions.length || 0,
      friends: initialData?.friends.length || 0,
      converts: initialData?.recentConverts.length || 0,
      returning: initialData?.returningMembers.length || 0,
      summary: newActions.length,
    };
  }, [initialData, newActions]);

  const prepareSubmitPayload = (isDraft: boolean): GuidedMeetingSubmitPayload => {
    if (!stake?.id || !selectedUnitId) {
      throw new Error('Unidade e Estaca obrigatórias.');
    }

    const reviewedList: ActionReviewUpdate[] = Object.values(reviewUpdates);

    return {
      meetingId: initialData?.existingDraft?.id || paramMeetingId || undefined,
      stakeId: stake.id,
      unitId: selectedUnitId,
      date: meetingDate || new Date().toISOString().slice(0, 10),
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

  const handleSaveDraft = () => {
    setIsSaving(true);
    try {
      const payload = prepareSubmitPayload(true);
      saveGuidedMeeting(payload, user);
      toast.success('Rascunho da reunião salvo com sucesso.');
    } catch (err: any) {
      toast.error(err.message || 'Erro ao salvar rascunho.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleFinalizeMeeting = () => {
    if (!confirm('Deseja finalizar a reunião de coordenação missionária? O status da semana será atualizado e as ações combinadas serão registradas.')) {
      return;
    }

    setIsSaving(true);
    try {
      const payload = prepareSubmitPayload(false);
      saveGuidedMeeting(payload, user);
      toast.success('Reunião de coordenação missionária finalizada com sucesso!');
      router.push('/estaca/sumo/coordenacao-missionaria');
    } catch (err: any) {
      toast.error(err.message || 'Erro ao finalizar reunião.');
    } finally {
      setIsSaving(false);
    }
  };

  const currentStepIndex = GUIDED_MEETING_STEPS.findIndex(s => s.id === currentStepId);

  const handleNextStep = () => {
    if (currentStepIndex < GUIDED_MEETING_STEPS.length - 1) {
      setCurrentStepId(GUIDED_MEETING_STEPS[currentStepIndex + 1].id);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handlePrevStep = () => {
    if (currentStepIndex > 0) {
      setCurrentStepId(GUIDED_MEETING_STEPS[currentStepIndex - 1].id);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  if (!mounted || !initialData) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3 text-on-surface-variant">
        <MaterialSymbol name="progress_activity" size={32} className="animate-spin text-management" />
        <p className="text-sm font-semibold">Carregando reunião guiada...</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto" id="guided-meeting-container">
      {/* 1. Cabeçalho */}
      <header className="space-y-2 pt-1">
        <BackButton href="/estaca/sumo/coordenacao-missionaria" />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-management flex items-center gap-2">
              <span>Coordenação Missionária Guiada</span>
              {initialData.existingDraft?.isDraft && (
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-950 border border-amber-300">
                  Rascunho
                </span>
              )}
            </h1>
            <p className="text-xs sm:text-sm text-on-surface-variant">
              Guia prático para conduzir a reunião de coordenação missionária na {initialData.unit.name}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <SecondaryButton
              onClick={handleSaveDraft}
              disabled={isSaving}
              className="text-xs min-h-10 px-3 justify-center"
            >
              Salvar rascunho
            </SecondaryButton>
            <PrimaryButton
              onClick={handleFinalizeMeeting}
              disabled={isSaving}
              className="text-xs min-h-10 px-4 justify-center font-bold"
            >
              Finalizar
            </PrimaryButton>
          </div>
        </div>
      </header>

      {/* 2. Stepper Horizontal Móvel */}
      <MissionaryMeetingStepper
        currentStepId={currentStepId}
        onSelectStep={stepId => setCurrentStepId(stepId)}
        badgeCounts={badgeCounts}
      />

      {/* 3. Seções Guiadas */}
      <main className="space-y-4">
        {currentStepId === 'info' && (
          <MissionaryInfoSection
            unit={initialData.unit}
            availableUnits={availableUnits}
            selectedUnitId={selectedUnitId}
            onSelectUnitId={setSelectedUnitId}
            date={meetingDate}
            onChangeDate={setMeetingDate}
            time={meetingTime}
            onChangeTime={setMeetingTime}
            format={meetingFormat}
            onChangeFormat={setMeetingFormat}
            locationOrLink={meetingLocationOrLink}
            onChangeLocationOrLink={setMeetingLocationOrLink}
            participants={participants}
            onChangeParticipants={setParticipants}
          />
        )}

        {currentStepId === 'review' && (
          <MissionaryActionsReviewSection
            pendingActions={initialData.pendingActions}
            reviewUpdates={reviewUpdates}
            onUpdateActionReview={handleUpdateActionReview}
            onOpenCreateActionDialog={handleOpenActionDialog}
          />
        )}

        {currentStepId === 'friends' && (
          <MissionaryFriendsSection
            friends={initialData.friends}
            discussions={discussions}
            onUpdateDiscussion={handleUpdateDiscussion}
            onOpenCreateActionDialog={handleOpenActionDialog}
            createdActionsForPerson={createdActionsByPerson}
          />
        )}

        {currentStepId === 'converts' && (
          <MissionaryRecentConvertsSection
            recentConverts={initialData.recentConverts}
            discussions={discussions}
            onUpdateDiscussion={handleUpdateDiscussion}
            onOpenCreateActionDialog={handleOpenActionDialog}
            createdActionsForPerson={createdActionsByPerson}
          />
        )}

        {currentStepId === 'returning' && (
          <MissionaryReturningMembersSection
            returningMembers={initialData.returningMembers}
            discussions={discussions}
            onUpdateDiscussion={handleUpdateDiscussion}
            onOpenCreateActionDialog={handleOpenActionDialog}
            createdActionsForPerson={createdActionsByPerson}
          />
        )}

        {currentStepId === 'topics' && (
          <MissionaryGeneralTopicsSection
            topics={generalTopics}
            onChangeTopics={setGeneralTopics}
          />
        )}

        {currentStepId === 'summary' && (
          <MissionarySummarySection
            participants={participants}
            discussions={discussions}
            reviewedActions={reviewUpdates}
            pendingActionsList={initialData.pendingActions}
            newActions={newActions}
            generalTopics={generalTopics}
            notes={generalNotes}
            onChangeNotes={setGeneralNotes}
            onSaveDraft={handleSaveDraft}
            onFinalizeMeeting={handleFinalizeMeeting}
            isSaving={isSaving}
          />
        )}
      </main>

      {/* 4. Barra Inferior de Navegação entre Seções */}
      <footer className="pt-2 flex items-center justify-between gap-3">
        {currentStepIndex > 0 ? (
          <SecondaryButton
            onClick={handlePrevStep}
            iconLeft="arrow_back"
            className="text-xs sm:text-sm min-h-11 px-4"
          >
            {GUIDED_MEETING_STEPS[currentStepIndex - 1].shortLabel}
          </SecondaryButton>
        ) : (
          <div />
        )}

        {currentStepIndex < GUIDED_MEETING_STEPS.length - 1 ? (
          <PrimaryButton
            onClick={handleNextStep}
            iconRight="arrow_forward"
            className="text-xs sm:text-sm min-h-11 px-6 font-bold"
          >
            Próximo: {GUIDED_MEETING_STEPS[currentStepIndex + 1].shortLabel}
          </PrimaryButton>
        ) : (
          <PrimaryButton
            onClick={handleFinalizeMeeting}
            disabled={isSaving}
            className="text-xs sm:text-sm min-h-11 px-6 font-bold"
          >
            Finalizar reunião
          </PrimaryButton>
        )}
      </footer>

      {/* Modal de Criação / Edição de Ações */}
      {isActionDialogOpen && (
        <MissionaryActionDialog
          isOpen={isActionDialogOpen}
          onClose={() => setIsActionDialogOpen(false)}
          onSaveAction={handleSaveActionFromDialog}
          availableParticipants={participants}
          initialData={actionDialogInitialData}
        />
      )}
    </div>
  );
}

export default function GuidedMissionCoordinationPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col items-center justify-center py-20 gap-3 text-on-surface-variant">
          <MaterialSymbol name="progress_activity" size={32} className="animate-spin text-management" />
          <p className="text-sm font-semibold">Carregando...</p>
        </div>
      }
    >
      <GuidedMeetingContent />
    </Suspense>
  );
}
