import React from 'react';
import StakeUnitProfileDetailClient from './client';

export default async function StakeUnitProfileDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <StakeUnitProfileDetailClient unitId={id} />;
}
