import React from 'react';
import ManagedUnitDetailClient from './client';

export default async function ManagedUnitDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ManagedUnitDetailClient unitId={id} />;
}
