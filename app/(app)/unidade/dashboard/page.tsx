"use client";
import { useEffect, useState } from 'react';
import UnidadeDashboardClient from './client';

export default function UnidadeDashboard() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  return <UnidadeDashboardClient />;
}
