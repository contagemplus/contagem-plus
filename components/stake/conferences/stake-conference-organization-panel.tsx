import { MaterialSymbol } from '@/components/design-system';

const supportAreas = [
  {
    icon: 'how_to_reg',
    title: 'Recepção e acolhimento',
    description: 'Organização das informações de apoio à chegada dos participantes.',
  },
  {
    icon: 'event_seat',
    title: 'Organização do espaço',
    description: 'Registro das equipes e informações relacionadas ao local da conferência.',
  },
  {
    icon: 'live_tv',
    title: 'Transmissão',
    description: 'Informações das unidades ou equipes envolvidas na transmissão.',
  },
  {
    icon: 'local_parking',
    title: 'Apoio operacional',
    description: 'Registro geral de áreas de apoio da conferência.',
  },
];

export default function StakeConferenceOrganizationPanel() {
  return (
    <section className="rounded-2xl border border-outline-variant bg-surface p-5 space-y-4">
      <div className="flex items-center gap-3">
        <MaterialSymbol name="groups" size={24} />
        <div>
          <h2 className="text-lg font-semibold">Organização da conferência</h2>
          <p className="text-sm text-on-surface-variant">
            Registro das áreas de apoio e organização da conferência da Estaca.
          </p>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {supportAreas.map((item) => (
          <div key={item.title} className="rounded-xl border border-outline-variant p-4">
            <div className="flex items-center gap-2">
              <MaterialSymbol name={item.icon} size={22} />
              <h3 className="font-medium">{item.title}</h3>
            </div>
            <p className="mt-2 text-sm text-on-surface-variant">
              {item.description}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
