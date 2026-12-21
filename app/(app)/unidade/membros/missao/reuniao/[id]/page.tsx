'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { EmptyState, RouteLoadingView } from '@/components/design-system';
import { useAuth } from '@/components/auth-provider';
import { useDbSubscribe } from '@/lib/hooks/useDbSubscribe';
import { resolveStakeIdForUnit } from '@/lib/services/stake-mission-coordination';
import { MissionaryMeetingDetailView } from '@/components/stake/missionary/missionary-meeting-detail-view';

export default function UnitMissionMeetingDetailPage() {
  const params = useParams();
  const { user, isLoading } = useAuth();
  const dbTick = useDbSubscribe();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const meetingId = (params?.id as string) || '';
  const unitId = user?.unitId;

  const stakeId = useMemo(() => {
    void dbTick;
    if (!mounted) return null;
    return resolveStakeIdForUnit(unitId, user || null);
  }, [mounted, unitId, user, dbTick]);

  if (isLoading || !mounted) {
    return (
      <div className="w-full max-w-4xl mx-auto py-4">
        <RouteLoadingView title="Carregando detalhes da reunião..." variant="detail" />
      </div>
    );
  }

  if (!unitId || !stakeId) {
    return (
      <div className="w-full max-w-3xl mx-auto py-6">
        <EmptyState
          icon="info"
          title="Unidade não vinculada"
          description="Não foi possível localizar os dados desta unidade para exibir a ata da reunião."
        />
      </div>
    );
  }

  return (
    <MissionaryMeetingDetailView
      scopeMode="unidade"
      stakeId={stakeId}
      meetingId={meetingId}
      fixedUnitId={unitId}
      basePath="/unidade/membros/missao"
    />
  );
}
