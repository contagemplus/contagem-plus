export function MissionCoordinationPanel({
  units = [],
}: {
  units?: {
    name: string;
    status?: string;
  }[];
}) {
  return (
    <section className="rounded-xl border p-4">
      <h2 className="font-semibold">
        Acompanhamento da Coordenação Missionária
      </h2>

      <div className="mt-3 space-y-2">
        {units.map((unit) => (
          <div key={unit.name} className="text-sm">
            {unit.name} - {unit.status || "Não informado"}
          </div>
        ))}
      </div>
    </section>
  );
}
