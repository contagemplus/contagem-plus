import { MaterialSymbol } from '@/components/design-system';

const sections = [
  {
    icon: 'edit_calendar',
    title: 'Cadastro da conferência',
    description: 'Tema, escritura, autoridade visitante e informações gerais.',
  },
  {
    icon: 'event_note',
    title: 'Sessões',
    description: 'Organização das sessões e programação da conferência.',
  },
  {
    icon: 'groups',
    title: 'Participação das unidades',
    description: 'Registro numérico de frequência por unidade.',
  },
  {
    icon: 'history',
    title: 'Histórico',
    description: 'Consulta das conferências realizadas anteriormente.',
  },
  {
    icon: 'folder_open',
    title: 'Materiais',
    description: 'Programas, documentos, links e arquivos institucionais.',
  },
];

export default function StakeConferenceManagementPanel() {
  return (
    <section className="rounded-2xl border border-outline-variant bg-surface p-5 space-y-4">
      <div className="flex items-center gap-3">
        <MaterialSymbol name="event" size={24} />
        <div>
          <h2 className="text-lg font-semibold">Conferências da Estaca</h2>
          <p className="text-sm text-on-surface-variant">
            Organização e consulta das conferências da Estaca.
          </p>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {sections.map((item) => (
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
