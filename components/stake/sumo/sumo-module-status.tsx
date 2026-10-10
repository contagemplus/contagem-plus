export function SumoModuleStatus({
  title,
  status,
}: {
  title: string;
  status: string;
}) {
  return (
    <section className="rounded-xl border p-4">
      <h3 className="font-semibold">{title}</h3>
      <p className="text-sm mt-2">{status}</p>
    </section>
  );
}
