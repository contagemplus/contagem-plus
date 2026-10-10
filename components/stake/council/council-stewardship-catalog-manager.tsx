import { MaterialSymbol } from '@/components/design-system';

const defaultStewardships = [
  'Obra Missionária',
  'Seminário',
  'Templo e História da Família',
];

export default function CouncilStewardshipCatalogManager() {
  return (
    <section className="rounded-3xl border border-outline-variant bg-surface p-5 space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-management">Mordomias do Conselho</h2>
        <p className="text-sm text-on-surface-variant">
          Organize as áreas de responsabilidade utilizadas pelos membros do Conselho.
        </p>
      </div>

      <div className="space-y-2">
        {defaultStewardships.map((item) => (
          <div key={item} className="flex items-center justify-between rounded-2xl bg-surface-container p-3">
            <span>{item}</span>
            <MaterialSymbol name="edit" size={20} />
          </div>
        ))}
      </div>

      <button className="rounded-full px-4 py-2 bg-primary text-on-primary">
        Nova mordomia
      </button>
    </section>
  );
}
