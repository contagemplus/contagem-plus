export function SumoResponsibilityEditor({
  memberName,
}: {
  memberName: string;
}) {
  return (
    <section className="rounded-xl border p-4">
      <h3 className="font-semibold">
        Editar responsabilidades do SUMO
      </h3>

      <p className="text-sm mt-2">
        Membro: {memberName}
      </p>

      <div className="mt-4 text-sm">
        Seleção de VA, RT, mordomias e organizações preparada para integração
        com o cadastro administrativo.
      </div>
    </section>
  );
}
