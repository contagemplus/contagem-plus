'use client';

import { Card, MaterialSymbol } from '@/components/design-system';

type Props = {
  title?: string;
  date?: string;
  theme?: string;
};

export function StakeConferenceSummaryCard({ title, date, theme }: Props) {
  return (
    <Card className="p-5">
      <div className="flex items-start gap-3">
        <MaterialSymbol name="event" size={24} />
        <div>
          <h3 className="font-semibold">Próxima conferência</h3>
          <p className="text-sm mt-1">
            {title || 'Nenhuma conferência registrada'}
          </p>
          {date && <p className="text-sm mt-1">{date}</p>}
          {theme && (
            <p className="text-sm mt-1">
              Tema: {theme}
            </p>
          )}
        </div>
      </div>
    </Card>
  );
}
