"use client";
import { useEffect, useState } from 'react';
import DadosUnidadeClient from './client';

export default function DadosUnidade() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  return <DadosUnidadeClient />;
}
