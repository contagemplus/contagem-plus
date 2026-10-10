import { MaterialSymbol } from '@/components/design-system';

export default function StakeConferenceAttendanceManagementPanel() {
  return (
    <section className="rounded-2xl border border-outline-variant bg-surface p-5 space-y-4">
      <div className="flex items-center gap-3">
        <MaterialSymbol name="groups" size={24} />
        <div>
          <h2 className="text-lg font-semibold">Participação da Conferência</h2>
          <p className="text-sm text-on-surface-variant">
            Registro numérico da participação das unidades em cada sessão.
          </p>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <div className="rounded-xl bg-surface-container p-4">
          <p className="text-sm text-on-surface-variant">Unidades registradas</p>
          <p className="text-2xl font-semibold">0</p>
        </div>
        <div className="rounded-xl bg-surface-container p-4">
          <p className="text-sm text-on-surface-variant">Participantes registrados</p>
          <p className="text-2xl font-semibold">0</p>
        </div>
        <div className="rounded-xl bg-surface-container p-4">
          <p className="text-sm text-on-surface-variant">Histórico</p>
          <p className="text-2xl font-semibold">Consulta</p>
        </div>
      </div>

      <p className="text-sm text-on-surface-variant">
        Esta área é destinada ao registro histórico da participação, sem comparação ou classificação entre unidades.
      </p>
    </section>
  );
}
