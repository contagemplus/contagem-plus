'use client';

import { Card, MaterialSymbol } from '@/components/design-system';

type Props = {
  title?: string;
  theme?: string;
  authority?: string;
  year?: number;
};

export function StakeConferenceHistoryDetailPanel({title, theme, authority, year}: Props) {
  return (
    <Card className="p-5 space-y-4">
      <div className="flex items-start gap-3">
        <MaterialSymbol name="history" size={26} />
        <div>
          <h2 className="font-semibold">Memória da Conferência</h2>
          <p className="text-sm text-on-surface-variant">
            Registro histórico das informações importantes da conferência.
          </p>
        </div>
      </div>
      <div className="space-y-2 text-sm">
        {title && <p><strong>Conferência:</strong> {title}</p>}
        {year && <p><strong>Ano:</strong> {year}</p>}
        {theme && <p><strong>Tema:</strong> {theme}</p>}
        {authority && <p><strong>Autoridade visitante:</strong> {authority}</p>}
      </div>
    </Card>
  );
}
