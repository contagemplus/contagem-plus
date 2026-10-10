import React from 'react';

type Props = {
  total: number;
  filtered: number;
  friends: number;
  members: number;
};

export function MemberQuickStatsCard({ total, filtered, friends, members }: Props) {
  return (
    <div className="rounded-xl border p-3">
      <div className="text-sm font-medium">Indicadores rápidos</div>
      <div className="mt-2 grid grid-cols-3 gap-2 text-sm">
        <div>
          <div className="font-semibold">{total}</div>
          <div>Total</div>
        </div>
        <div>
          <div className="font-semibold">{members}</div>
          <div>Membros</div>
        </div>
        <div>
          <div className="font-semibold">{filtered}</div>
          <div>Exibidos</div>
        </div>
      </div>
    </div>
  );
}
