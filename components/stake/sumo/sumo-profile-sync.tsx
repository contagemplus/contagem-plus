export function SumoProfileSync({
  syncedAt,
}: {
  syncedAt?: string;
}) {
  return (
    <section className="rounded-xl border p-4">
      <h3 className="font-semibold">
        Sincronização do perfil SUMO
      </h3>

      <p className="text-sm mt-2">
        Dados administrativos e Minha Atuação utilizam a mesma fonte.
      </p>

      {syncedAt && (
        <p className="text-sm">
          Última sincronização: {syncedAt}
        </p>
      )}
    </section>
  );
}
