import { MaterialSymbol } from "@/components/design-system";

type Props = {
  canEdit?: boolean;
};

export default function CouncilResponsibilityEditor({ canEdit = false }: Props) {
  return (
    <section className="rounded-2xl border p-4">
      <div className="flex items-center gap-2">
        <MaterialSymbol icon="edit" />
        <h2 className="font-semibold">Responsabilidades do Conselho</h2>
      </div>
      <p className="mt-2 text-sm">
        Edite unidades acompanhadas, mordomias, organizações e indicadores
        relacionados.
      </p>
      {!canEdit && (
        <p className="mt-3 text-sm">Somente visualização.</p>
      )}
    </section>
  );
}
