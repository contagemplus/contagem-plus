export function SumoMyProfile({
  profile,
}: {
  profile: {
    name: string;
    unit?: string;
    responsibilities?: string[];
    mordomias?: string[];
  };
}) {
  return (
    <section className="rounded-xl border p-4">
      <h2 className="font-semibold">
        Minha Atuação no SUMO
      </h2>

      <p className="mt-2">{profile.name}</p>

      {profile.unit && (
        <p className="text-sm">
          Unidade: {profile.unit}
        </p>
      )}

      <div className="mt-3">
        <p className="font-medium">Responsabilidades</p>
        {profile.responsibilities?.map((item) => (
          <p className="text-sm" key={item}>{item}</p>
        ))}
      </div>

      <div className="mt-3">
        <p className="font-medium">Mordomias</p>
        {profile.mordomias?.map((item) => (
          <p className="text-sm" key={item}>{item}</p>
        ))}
      </div>
    </section>
  );
}
