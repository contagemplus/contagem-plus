import { MaterialSymbol } from '@/components/design-system';

export function StakeConferenceAttendanceSummaryCard({
  attendances = [],
}: {
  attendances?: { unitId: string; quantity: number }[];
}) {
  const total = attendances.reduce((sum, item) => sum + (item.quantity || 0), 0);

  if (!attendances.length) return null;

  return (
    <section className="rounded-xl border p-4">
      <div className="flex items-center gap-2">
        <MaterialSymbol icon="groups" />
        <h3 className="font-semibold">Participação da conferência</h3>
      </div>
      <p className="text-sm mt-2">
        Total registrado: {total} pessoas
      </p>
      <div className="mt-3 space-y-2">
        {attendances.map((item) => (
          <div key={item.unitId} className="flex justify-between text-sm">
            <span>{item.unitId}</span>
            <span>{item.quantity} pessoas</span>
          </div>
        ))}
      </div>
    </section>
  );
}
