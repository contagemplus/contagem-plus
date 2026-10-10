'use client';

import { Card, MaterialSymbol } from '@/components/design-system';

type ConferenceItem = {
  id: string;
  title: string;
  year: number;
  status?: string;
};

export function StakeConferenceHistoryCard({ conferences = [] }: { conferences?: ConferenceItem[] }) {
  if (!conferences.length) return null;

  return (
    <Card className="p-5">
      <div className="flex items-start gap-3">
        <MaterialSymbol name="history" size={24} />
        <div className="flex-1">
          <h2 className="font-semibold">Histórico das conferências</h2>
          <p className="text-sm text-on-surface-variant mt-1">
            Consulte conferências anteriores da Estaca.
          </p>
          <div className="mt-4 space-y-3">
            {conferences.map((conference) => (
              <div key={conference.id} className="rounded-lg border p-3">
                <p className="font-medium">{conference.title}</p>
                <p className="text-sm text-on-surface-variant">
                  {conference.year}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Card>
  );
}
