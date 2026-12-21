'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  BackButton,
  ConfirmDialog,
  EmptyState,
  MaterialSymbol,
  RouteLoadingView,
  SecondaryButton,
  toast,
} from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { useSafeAuth } from '@/components/auth-provider';
import { useDbSubscribe } from '@/lib/hooks/useDbSubscribe';
import { canEditStakeModuleCard } from '@/lib/services/account-permissions';
import { CouncilMeetingInteractiveMinute } from '@/components/stake/council/council-meeting-interactive-minute';
import {
  cancelStakeCouncilMeeting,
  completeStakeCouncilMeeting,
  getStakeCouncilMeeting,
} from '@/lib/services/stake-council';
import type { StakeCouncilMeeting } from '@/lib/types';

export default function AtaSumoConselhoDetalhePage() {
  const router = useRouter();
  const routeParams = useParams();
  const meetingId =
    typeof routeParams?.id === 'string'
      ? routeParams.id
      : Array.isArray(routeParams?.id)
      ? routeParams.id[0]
      : '';

  const { stake, units } = useStakeScope();
  const { user } = useSafeAuth();
  const dbTick = useDbSubscribe();
  const stakeId = stake?.id || 's1';

  const [mounted, setMounted] = useState(false);
  const [meeting, setMeeting] = useState<StakeCouncilMeeting | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [confirmCompleteOpen, setConfirmCompleteOpen] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    void dbTick;
    if (mounted && stakeId && meetingId) {
      const found = getStakeCouncilMeeting(stakeId, meetingId);
      if (found) {
        setMeeting(found);
        setNotFound(false);
      } else {
        setMeeting(null);
        setNotFound(true);
      }
    }
  }, [mounted, stakeId, meetingId, dbTick]);

  const canManage = user
    ? canEditStakeModuleCard(user, 'conselho', 'reuniao_sumo', stakeId)
    : false;

  const handleConfirmComplete = () => {
    if (!meeting) return;
    try {
      const completed = completeStakeCouncilMeeting(stakeId, meeting.id);
      setMeeting(completed);
      setConfirmCompleteOpen(false);
      toast.success('Reunião concluída e arquivada com sucesso.');
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao concluir reunião.');
    }
  };

  const handleConfirmCancel = () => {
    if (!meeting) return;
    try {
      const canceled = cancelStakeCouncilMeeting(stakeId, meeting.id);
      setMeeting(canceled);
      setConfirmCancelOpen(false);
      toast.info('Reunião cancelada preservando histórico.');
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao cancelar reunião.');
    }
  };

  if (notFound) {
    return (
      <div className="flex flex-col pb-10 gap-3.5 w-full max-w-4xl mx-auto">
        <div className="pt-1">
          <BackButton href="/estaca/sumo/reunioes" />
        </div>
        <EmptyState
          icon="event_busy"
          title="Reunião não encontrada"
          description="A reunião solicitada não existe ou foi removida."
          action={
            <SecondaryButton onClick={() => router.push('/estaca/sumo/reunioes')}>
              Voltar para Reuniões
            </SecondaryButton>
          }
        />
      </div>
    );
  }

  if (!mounted || !meeting) {
    return (
      <div className="w-full max-w-4xl mx-auto py-4">
        <RouteLoadingView title="Carregando ata interativa..." variant="detail" />
      </div>
    );
  }

  return (
    <div className="flex flex-col pb-10 gap-3.5 w-full max-w-4xl mx-auto">
      {/* Botão de retorno rápido */}
      <div className="pt-1 flex items-center justify-between gap-2">
        <BackButton href="/estaca/sumo/reunioes" />
      </div>

      {mounted && user && !canManage && (
        <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-info-container text-on-info-container border border-info-border text-xs font-medium">
          <MaterialSymbol name="visibility" size={18} className="shrink-0" />
          <span>Visualização em modo somente leitura para membros do Sumo Conselho.</span>
        </div>
      )}

      {/* Visualização da Ata Interativa */}
      <CouncilMeetingInteractiveMinute
        meeting={meeting}
        units={units}
        stakeId={stakeId}
        onEdit={() => router.push(`/estaca/sumo/reunioes/${meetingId}/editar`)}
        onMeetingUpdated={(updated) => setMeeting(updated)}
        onCompleteMeeting={() => setConfirmCompleteOpen(true)}
        onCancelMeeting={() => setConfirmCancelOpen(true)}
        canManage={canManage}
      />

      <ConfirmDialog
        isOpen={confirmCompleteOpen}
        title="Finalizar reunião do Sumo Conselho?"
        description="A reunião será marcada como concluída. Todos os registros de ata, deliberações e presença serão preservados."
        confirmText="Concluir Reunião"
        onConfirm={handleConfirmComplete}
        onCancel={() => setConfirmCompleteOpen(false)}
      />

      <ConfirmDialog
        isOpen={confirmCancelOpen}
        title="Cancelar reunião do Sumo Conselho?"
        description="A reunião continuará no histórico como cancelada, preservando os registros institucionais."
        confirmText="Cancelar Reunião"
        isDestructive
        onConfirm={handleConfirmCancel}
        onCancel={() => setConfirmCancelOpen(false)}
      />
    </div>
  );
}
