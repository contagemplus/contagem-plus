'use client';

import Link from 'next/link';
import { Card } from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { getStakeConferenceOverview } from '@/lib/services/stake-conferences';
import { StakeConferenceHistoryDetailPanel } from '@/components/stake/conferences/stake-conference-history-detail-panel';

export default function StakeConferenceHistoryPage() {
  const { stake } = useStakeScope();
  const history = stake ? getStakeConferenceOverview(stake.id).history : [];

  return (
    <div className="space-y-6">
      <Link href="/estaca/conselho/conferencias" className="text-sm">
        ← Voltar para Conferências
      </Link>
      <h1 className="text-2xl font-bold text-management">Histórico de Conferências</h1>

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
