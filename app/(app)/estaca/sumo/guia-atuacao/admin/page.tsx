import Link from 'next/link';
import { getGuideTopics } from '@/lib/services/stake-sumo-guide';

export default function GuiaAtuacaoAdminPage() {
  const topics = getGuideTopics ? getGuideTopics() : [];

  return (
    <main className="p-4 space-y-4">
      <h1 className="text-xl font-semibold">Administração do Guia de Atuação</h1>
      <p className="text-sm">
        Área destinada à Presidência da Estaca para organizar conteúdos do Guia.
      </p>

      <section className="space-y-3">
        {topics.map((topic:any) => (
          <div key={topic.id} className="rounded-lg border p-3">
            <div className="font-medium">{topic.title}</div>
            <div className="text-sm">{topic.type} {topic.code ? `• ${topic.code}` : ''}</div>
            <Link href={`/estaca/sumo/guia-atuacao/admin/${topic.id}`} className="mt-2 inline-block rounded border px-3 py-1 text-sm">
              Editar conteúdo
            </Link>
          </div>
        ))}
      </section>
    </main>
  );
}
