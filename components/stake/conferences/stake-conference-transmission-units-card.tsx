'use client';

import { Card } from '@/components/design-system';

export function StakeConferenceTransmissionUnitsCard({ units = [] }: { units?: any[] }) {
  return (
    <Card className="p-5 space-y-3">
      <h2 className="font-semibold">Unidades com transmissão</h2>
      {units.length === 0 ? (
        <p className="text-sm text-on-surface-variant">
          Nenhuma unidade foi registrada para acompanhar a transmissão nesta sessão.
        </p>
      ) : (
        <ul className="space-y-1 text-sm">
          {units.map((unit:any) => <li key={unit.id}>{unit.name}</li>)}
        </ul>
      )}
    </Card>
  );
}
