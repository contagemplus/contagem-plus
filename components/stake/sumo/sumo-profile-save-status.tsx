export function SumoProfileSaveStatus({
  updatedBy,
  updatedAt,
}: {
  updatedBy?: string;
  updatedAt?: string;
}) {
  return (
    <section className="rounded-xl border p-4">
      <h3 className="font-semibold">
        Última atualização
      </h3>

      <p className="text-sm">
        {updatedBy || "Não informado"}
      </p>

      {updatedAt && (
        <p className="text-sm">
          {updatedAt}
        </p>
      )}
    </section>
  );
}
