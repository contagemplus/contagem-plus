'use client';

import { Card } from '@/components/design-system';

export function StakeConferenceConsolidatedView() {
  const sections = [
    'Informações gerais',
    'Sessões',
    'Programação',
    'Participantes e discursos',
    'Organização',
    'Participação',
    'Transmissão',
    'Materiais',
    'Histórico',
  ];

  return (
    <Card className="p-5 space-y-4">
      <div>
        <h2 className="font-semibold">Resumo da Conferência</h2>
        <p className="text-sm text-on-surface-variant">
          Visão geral das informações registradas da conferência da Estaca.
        </p>
      </div>
      <div className="grid gap-2 md:grid-cols-3">
        {sections.map((section) => (
          <div key={section} className="rounded-xl border p-3 text-sm">
            {section}
          </div>
        ))}
      </div>
    </Card>
  );
}
