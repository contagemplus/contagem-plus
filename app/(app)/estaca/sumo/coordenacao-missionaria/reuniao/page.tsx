'use client';

import React, { Suspense } from 'react';
import { RouteLoadingView } from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { MissionaryGuidedMeetingView } from '@/components/stake/missionary/missionary-guided-meeting-view';

function StakeGuidedMeetingWrapper() {
  const { stake } = useStakeScope();
  if (!stake?.id) {
    return (
      <div className="w-full max-w-5xl mx-auto py-4">
        <RouteLoadingView title="Preparando coordenação missionária..." variant="detail" />
      </div>
    );
  }

  return (
    <MissionaryGuidedMeetingView
      scopeMode="estaca"
      stakeId={stake.id}
      basePath="/estaca/sumo/coordenacao-missionaria"
    />
  );
}

export default function GuidedMissionCoordinationPage() {
  return (
    <Suspense
      fallback={
        <div className="w-full max-w-5xl mx-auto py-4">
          <RouteLoadingView title="Preparando coordenação missionária..." variant="detail" />
        </div>
      }
    >
      <StakeGuidedMeetingWrapper />
    </Suspense>
  );
}
