import React from 'react';
import StakeUnitAttendanceDetailClient from './client';

export default async function StakeUnitAttendanceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <StakeUnitAttendanceDetailClient unitId={id} />;
}
