'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BackButton, MaterialSymbol, RouteLoadingView, toast } from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { CouncilMeetingForm } from '@/components/stake/council/council-meeting-form';
import { CouncilEditGuard } from '@/components/stake/council/council-edit-guard';
import { createStakeCouncilMeeting, type CreateStakeCouncilMeetingInput } from '@/lib/services/stake-council';
import { db } from '@/lib/storage';
import type { Member } from '@/lib/types';

export default function NovaAtaSumoConselhoPage() {
  const router = useRouter();
  const { stake, units } = useStakeScope();
  const stakeId = stake?.id || 's1';

  const [mounted, setMounted] = useState(false);
  const [allMembers, setAllMembers] = useState<Member[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setMounted(true);
    const loaded = db.getMembers ? db.getMembers() : [];
    const unitIds = new Set(units.map((u) => u.id));
    setAllMembers(unitIds.size > 0 ? loaded.filter((m) => !m.unitId || unitIds.has(m.unitId)) : loaded);
  }, [units]);

  const handleSave = (data: any) => {
    setIsSaving(true);
    try {
      const created = createStakeCouncilMeeting(
        stakeId,
        data as CreateStakeCouncilMeetingInput
      );
      toast.success('Ata do Sumo Conselho criada com sucesso!');
      router.push(`/estaca/sumo/reunioes/${created.id}`);
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao criar ata do Sumo Conselho.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancel = () => {
    router.push('/estaca/sumo/reunioes');
  };

  if (!mounted) {
    return (
      <div className="w-full max-w-4xl mx-auto py-4">
        <RouteLoadingView title="Carregando formulário..." variant="detail" />
      </div>
    );
  }

  return (
    <CouncilEditGuard cardId="reuniao_sumo" backHref="/estaca/sumo/reunioes">
      <div className="flex flex-col pb-10 gap-3.5 w-full max-w-4xl mx-auto">
        {/* Navegação e Cabeçalho */}
        <div className="space-y-2 pt-1">
          <BackButton href="/estaca/sumo/reunioes" />

          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-management/10 text-management">
              <MaterialSymbol name="edit_document" size={24} />
            </span>
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-on-surface">
                Nova Ata do Sumo Conselho
              </h1>
              <p className="text-xs sm:text-sm text-on-surface-variant font-medium mt-0.5">
                Cadastre a pauta, orações, ensinamento doutrinário, desobrigações e apoios para a reunião.
              </p>
            </div>
          </div>
        </div>

        {/* Formulário Completo Dedicado */}
        <CouncilMeetingForm
          stakeId={stakeId}
          initialMeeting={null}
          units={units}
          allMembers={allMembers}
          onSave={handleSave}
          onCancel={handleCancel}
          isLoading={isSaving}
        />
      </div>
    </CouncilEditGuard>
  );
}
