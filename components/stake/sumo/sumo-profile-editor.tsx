export function SumoProfileEditor({
  memberName,
}: {
  memberName: string;
}) {
  return (
    <section className="rounded-xl border p-4">
      <h2 className="font-semibold">
        Perfil do SUMO
      </h2>

      <p className="text-sm mt-2">
        {memberName}
      </p>

      <div className="mt-4 text-sm">
        Editor preparado para dados administrativos,
        responsabilidades, VA, RT, mordomias e organizações.
      </div>
    </section>
  );
}
