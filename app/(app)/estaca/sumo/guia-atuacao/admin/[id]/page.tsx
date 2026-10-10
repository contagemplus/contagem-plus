import { getGuideTopics } from '@/lib/services/stake-sumo-guide';
import GuideTopicEditor from '@/components/stake/management/guide-topic-editor';

export default async function EditarGuiaTopicPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const topics = getGuideTopics ? getGuideTopics() : [];
  const topic = topics.find((item: any) => item.id === id);

  if(!topic){
    return <main className="p-4">Tópico não encontrado.</main>
  }

  return (
    <main className="p-4 space-y-4">
      <h1 className="text-xl font-semibold">Editar tópico do Guia</h1>
      <p className="text-sm">Atualize o conteúdo utilizado na orientação dos membros do SUMO.</p>
      <GuideTopicEditor topic={topic} />
    </main>
  );
}
