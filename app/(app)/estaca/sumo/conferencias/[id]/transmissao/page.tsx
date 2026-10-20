'use client';

import { useEffect, use } from 'react';
import { useRouter } from 'next/navigation';

export default function TransmissaoRedirectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const router = useRouter();
  const resolvedParams = use(params);
  const id = resolvedParams.id;

  useEffect(() => {
    router.replace(`/estaca/sumo/conferencias/${id}/responsabilidades`);
  }, [router, id]);

  return null;
}
