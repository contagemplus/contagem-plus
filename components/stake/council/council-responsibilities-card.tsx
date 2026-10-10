import React from "react";

type Responsibility = {
  name: string;
  unit?: string;
  organization?: string;
};

type Props = {
  responsibilities?: Responsibility[];
};

export default function CouncilResponsibilitiesCard({ responsibilities = [] }: Props) {
  return (
    <section className="rounded-2xl border p-4">
      <div className="mb-3">
        <h2 className="text-lg font-semibold">Responsabilidades do Conselho</h2>
        <p className="text-sm opacity-70">
          Consulte as responsabilidades cadastradas para os líderes da Estaca.
        </p>
      </div>

      {responsibilities.length === 0 ? (
        <p className="text-sm opacity-70">
          Nenhuma responsabilidade cadastrada.
        </p>
      ) : (
        <div className="space-y-3">
          {responsibilities.map((item, index) => (
            <div key={`${item.name}-${index}`} className="rounded-xl border p-3">
              <p className="font-medium">{item.name}</p>
              {item.organization && (
                <p className="text-sm opacity-70">{item.organization}</p>
              )}
              {item.unit && (
                <p className="text-sm opacity-70">{item.unit}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
