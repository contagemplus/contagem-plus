export function SumoResponsibilitySummary({
  profile,
}: {
  profile: {
    mordomias?: string[];
    responsibilities?: { code: string; label: string }[];
  };
}) {
  return (
    <section className="rounded-xl border p-4">
      <h3 className="font-semibold">Responsabilidades do SUMO</h3>

      {profile.responsibilities?.length ? (
        <div className="mt-2">
          {profile.responsibilities.map((item) => (
            <p key={item.code} className="text-sm">
              {item.label}
            </p>
          ))}
        </div>
      ) : null}

      {profile.mordomias?.length ? (
        <div className="mt-3">
          <p className="font-medium">Mordomias</p>
          {profile.mordomias.map((item) => (
            <p key={item} className="text-sm">{item}</p>
          ))}
        </div>
      ) : null}
    </section>
  );
}
