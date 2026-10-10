'use client';

export default function StakeConferenceTransmissionManagementPanel() {
  return (
    <section className="rounded-2xl border p-5 space-y-3">
      <div>
        <h2 className="text-lg font-semibold">Transmissão e unidades participantes</h2>
        <p className="text-sm text-on-surface-variant">
          Organização das unidades que acompanharão sessões da conferência por transmissão.
        </p>
      </div>

      <div className="rounded-xl bg-surface-container p-4 text-sm">
        A estrutura permite registrar plataforma, link de transmissão, unidades designadas
        e informações de apoio relacionadas à conferência.
      </div>
    </section>
  );
}
