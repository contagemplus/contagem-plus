import { MaterialSymbol } from "@/components/design-system";

export function CouncilMemberImportPanel() {
  return (
    <section className="rounded-xl border p-4">
      <div className="flex items-center gap-2">
        <MaterialSymbol icon="upload_file" />
        <h2 className="text-lg font-semibold">Importar responsabilidades do Conselho</h2>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        Cadastre os membros do Conselho e suas responsabilidades a partir de uma
        base organizada, mantendo unidades, mordomias e indicadores relacionados.
      </p>
      <div className="mt-4 rounded-lg border p-3 text-sm">
        Preparado para importar:
        <ul className="list-disc pl-5 mt-2">
          <li>Membros do Conselho</li>
          <li>Unidades acompanhadas</li>
          <li>Mordomias</li>
          <li>Organizações</li>
          <li>Indicadores relacionados</li>
        </ul>
      </div>
    </section>
  );
}
