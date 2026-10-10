import { MaterialSymbol } from '@/components/design-system';

const materials = [
  ['picture_as_pdf','Programa da Conferência','Programação oficial, sessões e participantes.'],
  ['description','Documentos','Orientações e arquivos importantes.'],
  ['link','Links importantes','Transmissão e páginas relacionadas.'],
  ['history','Arquivo histórico','Materiais de conferências anteriores.'],
];

export default function StakeConferenceMaterialsPanel() {
  return (
    <section className="rounded-2xl border border-outline-variant bg-surface p-5 space-y-4">
      <div className="flex items-center gap-3">
        <MaterialSymbol name="folder_open" size={24} />
        <div>
          <h2 className="text-lg font-semibold">Materiais da Conferência</h2>
          <p className="text-sm text-on-surface-variant">
            Biblioteca institucional de documentos e links relacionados à conferência.
          </p>
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {materials.map(([icon,title,description]) => (
          <div key={title} className="rounded-xl border border-outline-variant p-4">
            <div className="flex items-center gap-2">
              <MaterialSymbol name={icon} size={22} />
              <h3 className="font-medium">{title}</h3>
            </div>
            <p className="mt-2 text-sm text-on-surface-variant">{description}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
