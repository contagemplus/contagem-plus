export function SumoProfileForm({
  memberName,
}: {
  memberName: string;
}) {
  return (
    <form className="rounded-xl border p-4 space-y-4">
      <h2 className="font-semibold">
        Editar perfil do SUMO
      </h2>

      <p className="text-sm">
        Membro: {memberName}
      </p>

      <fieldset>
        <legend className="font-medium">
          Responsabilidades
        </legend>
        <p className="text-sm">
          Seleção de unidade, VA, RT, mordomias e organizações.
        </p>
      </fieldset>

      <button type="button">
        Salvar alterações
      </button>
    </form>
  );
}
