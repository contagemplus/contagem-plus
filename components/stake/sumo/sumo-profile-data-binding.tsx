export function SumoProfileDataBinding({
  profile,
}: {
  profile: {
    name: string;
    unit?: string;
    responsibilities?: string[];
  };
}) {
  return (
    <section className="rounded-xl border p-4">
      <h2 className="font-semibold">{profile.name}</h2>

      {profile.unit && (
        <p className="text-sm">Unidade: {profile.unit}</p>
      )}

      <div className="mt-3">
        <p className="font-medium">Responsabilidades</p>
        {profile.responsibilities?.map((item) => (
          <p key={item} className="text-sm">
            {item}
          </p>
        ))}
      </div>
    </section>
  );
}
