export function MissionCoordinationSummary({
  unit,
  schedule,
}: {
  unit: string;
  schedule?: string;
}) {
  return (
    <section className="rounded-xl border p-4">
      <h3 className="font-semibold">
        Coordenação Missionária
      </h3>

      <p className="text-sm mt-2">
        {unit}
      </p>

      {schedule && (
        <p className="text-sm">
          {schedule}
        </p>
      )}
    </section>
  );
}
