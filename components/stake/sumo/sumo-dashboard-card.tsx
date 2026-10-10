export function SumoDashboardCard({
  title,
  description,
  visible = true,
}: {
  title: string;
  description?: string;
  visible?: boolean;
}) {
  if (!visible) return null;

  return (
    <section className="rounded-xl border p-4">
      <h3 className="font-semibold">{title}</h3>
      {description && (
        <p className="text-sm mt-2">{description}</p>
      )}
    </section>
  );
}
