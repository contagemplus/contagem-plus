export function SumoGuideTopicCard({
  title,
  reference,
  visible = true,
}: {
  title: string;
  reference?: string;
  visible?: boolean;
}) {
  if (!visible) return null;

  return (
    <section className="rounded-xl border p-4">
      <h3 className="font-semibold">{title}</h3>

      {reference && (
        <p className="text-sm mt-2">
          Referência: {reference}
        </p>
      )}
    </section>
  );
}
