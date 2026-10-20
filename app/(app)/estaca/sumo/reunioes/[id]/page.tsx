'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { BackButton, ConfirmDialog, MaterialSymbol, toast } from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { useAuth } from '@/components/auth-provider';
import { CouncilMeetingInteractiveMinute } from '@/components/stake/council/council-meeting-interactive-minute';
import {
  canManageCouncilMeetings,
  completeStakeCouncilMeeting,
  getStakeCouncilMeeting,
} from '@/lib/services/stake-council';
import type { StakeCouncilMeeting } from '@/lib/types';

function useSafeAuth() {
  try {
    return useAuth();
  } catch {
    return { user: null, login: () => false, logout: () => {}, isLoading: false };
  }
}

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
  const stakeId = stake?.id || 's1';

  const [mounted, setMounted] = useState(false);
  const [meeting, setMeeting] = useState<StakeCouncilMeeting | null>(null);
  const [pendingCompletion, setPendingCompletion] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (mounted && stakeId && meetingId) {
      const found = getStakeCouncilMeeting(stakeId, meetingId);
      if (found) {
        setMeeting(found);
      } else {
        toast.error('Reunião não encontrada.');
        router.push('/estaca/sumo/reunioes');
      }
    }
  }, [mounted, stakeId, meetingId, router]);

  const canManage = mounted ? (user ? canManageCouncilMeetings(user, stakeId) : true) : true;

  const handleConfirmComplete = () => {
    if (!meetingId) return;
    try {
      completeStakeCouncilMeeting(stakeId, meetingId);
      toast.success('Reunião concluída e arquivada com sucesso.');
      setPendingCompletion(false);
      const updated = getStakeCouncilMeeting(stakeId, meetingId);
      if (updated) setMeeting(updated);
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao concluir reunião.');
    }
  };

  if (!mounted || !meeting) {
    return (
      <div className="w-full max-w-5xl mx-auto py-8 text-center text-xs text-on-surface-variant">
        Carregando ata interativa...
      </div>
    );
  }

  return (
    <div className="flex flex-col pb-10 gap-3.5 w-full max-w-5xl mx-auto">
      {/* Botão de retorno rápido */}
      <div className="pt-1">
        <BackButton href="/estaca/sumo/reunioes" />
      </div>

      {/* Visualização da Ata Interativa */}
      <CouncilMeetingInteractiveMinute
        meeting={meeting}
        units={units}
        stakeId={stakeId}
        onEdit={() => router.push(`/estaca/sumo/reunioes/${meetingId}/editar`)}
        onCompleteMeeting={() => setPendingCompletion(true)}
        canManage={canManage}
      />

      {/* Confirmação de Conclusão */}
      <ConfirmDialog
        isOpen={pendingCompletion}
        title="Concluir Reunião do Sumo Conselho"
        description="Tem certeza de que deseja concluir e arquivar esta reunião? A ata ficará arquivada no histórico oficial da Estaca."
        confirmText="Concluir e Arquivar"
        cancelText="Voltar"
        onConfirm={handleConfirmComplete}
        onCancel={() => setPendingCompletion(false)}
      />
    </div>
  );
}
