"use client";
import { useEffect, useState } from 'react';
import DadosUnidadeClient from './client';
import { SkeletonPage } from '@/components/design-system/skeletons';

export default function DadosUnidade() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return <SkeletonPage />;
  return <DadosUnidadeClient />;
}
