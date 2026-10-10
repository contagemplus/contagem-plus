'use client';

import Link from 'next/link';
import { Card, MaterialSymbol, PrimaryButton } from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { getStakeConferenceOverview } from '@/lib/services/stake-conferences';
import { StakeConferenceSummaryCard } from '@/components/stake/conferences/stake-conference-summary-card';
import { StakeConferenceHistoryCard } from '@/components/stake/conferences/stake-conference-history-card';

export default function StakeConferencesPage() {
  const { stake } = useStakeScope();

  const overview = stake
    ? getStakeConferenceOverview(stake.id)
    : {
        nextConference: undefined,
        upcomingConferences: [],
        history: [],
        canceled: [],
        metrics: { total: 0 },
      };

  return (
    <div className="space-y-6 sm:space-y-8">
      <header className="space-y-2">
        <Link href="/estaca/sumo" className="text-sm">
          ← Voltar para CONSELHO
        </Link>
        <h1 className="text-2xl font-bold text-management mt-3">
          Conferências da Estaca
        </h1>
        <p className="text-on-surface-variant">
          Organização, histórico e informações das conferências da Estaca.
        </p>
      </header>

      <StakeConferenceSummaryCard
        title={overview.nextConference?.title}
        theme={overview.nextConference?.theme}
      />

      <Card className="p-5">
        <div className="flex items-start gap-3">
          <MaterialSymbol name="event" size={26} />
          <div>
            <h2 className="font-semibold">Próxima Conferência</h2>
            <p className="text-sm mt-1">
              {overview.nextConference?.title || 'Nenhuma conferência próxima'}
            </p>
            {overview.nextConference?.theme && (
              <p className="text-sm mt-2">
                Tema: {overview.nextConference.theme}
              </p>
            )}
          </div>
        </div>
      </Card>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-sm text-on-surface-variant">Próximas</p>
          <p className="text-2xl font-bold">
            {overview.upcomingConferences.length}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-sm text-on-surface-variant">Histórico</p>
          <p className="text-2xl font-bold">{overview.history.length}</p>
        </Card>
        <Card className="p-4">
          <p className="text-sm text-on-surface-variant">Total</p>
          <p className="text-2xl font-bold">{overview.metrics.total}</p>
        </Card>
      </div>

      <section className="space-y-3">
        <h2 className="font-semibold">Conferências cadastradas</h2>

        {overview.upcomingConferences.length === 0 &&
        overview.history.length === 0 ? (
          <Card className="p-5">
            <div className="flex items-center gap-3">
              <MaterialSymbol name="info" size={24} />
              <p>Nenhuma conferência cadastrada</p>
            </div>
          </Card>
        ) : (
          [...overview.upcomingConferences, ...overview.history].map((conference) => (
            <Card key={conference.id} className="p-4">
              <div className="flex gap-3">
                <MaterialSymbol name="calendar_month" size={24} />
                <div>
                  <p className="font-semibold">{conference.title}</p>
                  <p className="text-sm">
                    {conference.year} · {conference.status}
                  </p>
                </div>
              </div>
            </Card>
          ))
        )}
      </section>

      <StakeConferenceHistoryCard conferences={overview.history} />

      <Link href="/estaca/sumo/conferencias/nova"><PrimaryButton>
        Criar conferência
      </PrimaryButton></Link>
    </div>
  );
}
