import { CouncilResponsibilityMap } from '@/components/stake/council/council-responsibility-map';

export default function MapResponsabilidadesPage() {
  return (
    <main className="p-4">
      <h1 className="mb-4 text-2xl font-semibold">Responsabilidades do Conselho</h1>
      <CouncilResponsibilityMap />
    </main>
  );
}
