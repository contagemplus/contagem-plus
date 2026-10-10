export function FourthSundayCard({
  unit,
  date,
  speaker,
  visible = true,
}: {
  unit: string;
  date?: string;
  speaker?: string;
  visible?: boolean;
}) {
  if (!visible) return null;

  return (
    <section className="rounded-xl border p-4">
      <h3 className="font-semibold">
        Próximo discurso de 4º domingo
      </h3>

      <p className="text-sm mt-2">{unit}</p>

      {date && (
        <p className="text-sm">{date}</p>
      )}

      {speaker && (
        <p className="text-sm">
          Responsável: {speaker}
        </p>
      )}
    </section>
  );
}
