'use client';

import { BackButton, Card } from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { getStakeConferenceOverview } from '@/lib/services/stake-conferences';
import { StakeConferenceHistoryDetailPanel } from '@/components/stake/conferences/stake-conference-history-detail-panel';

export default function StakeConferenceHistoryPage() {
  const { stake } = useStakeScope();
  const history = stake ? getStakeConferenceOverview(stake.id).history : [];

  return (
    <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
      <div className="space-y-3 pt-1">
        <BackButton href="/estaca/sumo/conferencias" />
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-management">
          Histórico de Conferências
        </h1>
      </div>

      {history.length === 0 ? (
        <Card className="p-5">Nenhuma conferência histórica cadastrada.</Card>
      ) : (
        history.map((conference) => (
          <StakeConferenceHistoryDetailPanel
            key={conference.id}
            title={conference.title}
            theme={conference.theme}
            authority={conference.presidingAuthority}
            year={conference.year}
          />
        ))
      )}
    </div>
  );
}
