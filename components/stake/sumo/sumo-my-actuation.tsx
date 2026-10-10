export function SumoMyActuation({
  name,
  unit,
  responsibilities = [],
  reports = [],
  mordomias = [],
}: {
  name: string;
  unit?: string;
  responsibilities?: string[];
  reports?: string[];
  mordomias?: string[];
}) {
  return (
    <section className="rounded-xl border p-4">
      <h2 className="font-semibold">
        Minha Atuação no SUMO
      </h2>

      <p className="mt-2">{name}</p>

      {unit && (
        <p className="text-sm">
          Unidade: {unit}
        </p>
      )}

      {responsibilities.length > 0 && (
        <div className="mt-3">
          <p className="font-medium">Responsabilidades</p>
          {responsibilities.map((item) => (
            <p className="text-sm" key={item}>{item}</p>
          ))}
        </div>
      )}

      {reports.length > 0 && (
        <div className="mt-3">
          <p className="font-medium">Relatórios</p>
          {reports.map((item) => (
            <p className="text-sm" key={item}>{item}</p>
          ))}
        </div>
      )}

      {mordomias.length > 0 && (
        <div className="mt-3">
          <p className="font-medium">Mordomias</p>
          {mordomias.map((item) => (
            <p className="text-sm" key={item}>{item}</p>
          ))}
        </div>
      )}
    </section>
  );
}
