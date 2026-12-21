'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { EmptyState, RouteLoadingView } from '@/components/design-system';
import { useAuth } from '@/components/auth-provider';
import { useDbSubscribe } from '@/lib/hooks/useDbSubscribe';
import { resolveStakeIdForUnit } from '@/lib/services/stake-mission-coordination';
import { MissionaryGuidedMeetingView } from '@/components/stake/missionary/missionary-guided-meeting-view';

function UnitGuidedMeetingWrapper() {
  const { user, isLoading } = useAuth();
  const dbTick = useDbSubscribe();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const unitId = user?.unitId;
  const stakeId = useMemo(() => {
    void dbTick;
    if (!mounted) return null;
    return resolveStakeIdForUnit(unitId, user || null);
  }, [mounted, unitId, user, dbTick]);

  if (isLoading || !mounted) {
    return (
      <div className="w-full max-w-5xl mx-auto py-4">
        <RouteLoadingView title="Preparando coordenação missionária..." variant="detail" />
      </div>
    );
  }

  if (!unitId || !stakeId) {
    return (
      <div className="w-full max-w-3xl mx-auto py-6">
        <EmptyState
          icon="info"
          title="Unidade não vinculada"
          description="Não foi possível localizar a estaca vinculada à sua unidade para conduzir a coordenação missionária."
        />
      </div>
    );
  }

  return (
    <MissionaryGuidedMeetingView
      scopeMode="unidade"
      stakeId={stakeId}
      fixedUnitId={unitId}
      basePath="/unidade/membros/missao"
    />
  );
}

export default function UnitGuidedMissionMeetingPage() {
  return (
    <Suspense
      fallback={
        <div className="w-full max-w-5xl mx-auto py-4">
          <RouteLoadingView title="Preparando coordenação missionária..." variant="detail" />
        </div>
      }
    >
      <UnitGuidedMeetingWrapper />
    </Suspense>
  );
}
