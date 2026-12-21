'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { BackButton, EmptyState, MaterialSymbol, RouteLoadingView, SecondaryButton, toast } from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { CouncilMeetingForm } from '@/components/stake/council/council-meeting-form';
import { CouncilEditGuard } from '@/components/stake/council/council-edit-guard';
import {
  deleteStakeCouncilMeeting,
  getStakeCouncilMeeting,
  updateStakeCouncilMeeting,
  type UpdateStakeCouncilMeetingInput,
} from '@/lib/services/stake-council';
import { db } from '@/lib/storage';
import type { Member, StakeCouncilMeeting } from '@/lib/types';

export default function EditarAtaSumoConselhoPage() {
  const router = useRouter();
  const routeParams = useParams();
  const meetingId =
    typeof routeParams?.id === 'string'
      ? routeParams.id
      : Array.isArray(routeParams?.id)
      ? routeParams.id[0]
      : '';

  const { stake, units } = useStakeScope();
  const stakeId = stake?.id || 's1';

  const [mounted, setMounted] = useState(false);
  const [meeting, setMeeting] = useState<StakeCouncilMeeting | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [allMembers, setAllMembers] = useState<Member[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setMounted(true);
    const loaded = db.getMembers ? db.getMembers() : [];
    const unitIds = new Set(units.map((u) => u.id));
    setAllMembers(unitIds.size > 0 ? loaded.filter((m) => !m.unitId || unitIds.has(m.unitId)) : loaded);
  }, [units]);

  useEffect(() => {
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
  }, [mounted, stakeId, meetingId]);

  const handleSave = (data: any) => {
    if (!meetingId) return;
    setIsSaving(true);
    try {
      updateStakeCouncilMeeting(
        stakeId,
        meetingId,
        data as UpdateStakeCouncilMeetingInput
      );
      toast.success('Ata do Sumo Conselho atualizada com sucesso!');
      router.push(`/estaca/sumo/reunioes/${meetingId}`);
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao atualizar ata do Sumo Conselho.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = (idToDelete: string) => {
    try {
      deleteStakeCouncilMeeting(stakeId, idToDelete);
      toast.info('Reunião e ata excluídas.');
      router.push('/estaca/sumo/reunioes');
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao excluir reunião.');
    }
  };

  const handleCancel = () => {
    if (meetingId) {
      router.push(`/estaca/sumo/reunioes/${meetingId}`);
    } else {
      router.push('/estaca/sumo/reunioes');
    }
  };

  if (notFound) {
    return (
      <CouncilEditGuard cardId="reuniao_sumo" backHref="/estaca/sumo/reunioes">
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
      </CouncilEditGuard>
    );
  }

  if (!mounted || !meeting) {
    return (
      <CouncilEditGuard cardId="reuniao_sumo" backHref="/estaca/sumo/reunioes">
        <div className="w-full max-w-4xl mx-auto py-4">
          <RouteLoadingView title="Carregando ata para edição..." variant="detail" />
        </div>
      </CouncilEditGuard>
    );
  }

  return (
    <CouncilEditGuard
      cardId="reuniao_sumo"
      backHref={`/estaca/sumo/reunioes/${meetingId}`}
    >
      <div className="flex flex-col pb-10 gap-3.5 w-full max-w-4xl mx-auto">
        {/* Navegação e Cabeçalho */}
        <div className="space-y-2 pt-1">
          <BackButton href={`/estaca/sumo/reunioes/${meetingId}`} />

          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-management/10 text-management">
              <MaterialSymbol name="edit_note" size={24} />
            </span>
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-on-surface">
                Editar Ata do Sumo Conselho
              </h1>
              <p className="text-xs sm:text-sm text-on-surface-variant font-medium mt-0.5">
                Atualize informações, pauta e deliberações desta reunião.
              </p>
            </div>
          </div>
        </div>

        {/* Formulário Completo Dedicado */}
        <CouncilMeetingForm
          stakeId={stakeId}
          initialMeeting={meeting}
          units={units}
          allMembers={allMembers}
          onSave={handleSave}
          onCancel={handleCancel}
          onDelete={handleDelete}
          isLoading={isSaving}
        />
      </div>
    </CouncilEditGuard>
  );
}
