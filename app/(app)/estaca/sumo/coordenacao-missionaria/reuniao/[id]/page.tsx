'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { RouteLoadingView } from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { MissionaryMeetingDetailView } from '@/components/stake/missionary/missionary-meeting-detail-view';

export default function MeetingDetailPage() {
  const params = useParams();
  const { stake } = useStakeScope();
  const meetingId = (params?.id as string) || '';

  if (!stake?.id) {
    return (
      <div className="w-full max-w-4xl mx-auto py-4">
        <RouteLoadingView title="Carregando detalhes da reunião..." variant="detail" />
      </div>
    );
  }

  return (
    <MissionaryMeetingDetailView
      scopeMode="estaca"
      stakeId={stake.id}
      meetingId={meetingId}
      basePath="/estaca/sumo/coordenacao-missionaria"
    />
  );
}
