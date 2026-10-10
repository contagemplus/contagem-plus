import React from 'react';

/**
 * ==================================================
 * SKELETONS - PADRÃO OFICIAL CONTAGEM+
 * ==================================================
 * Baseado na utilidade 'animate-pulse' do Tailwind CSS.
 */

interface SkeletonProps {
  className?: string;
}

/**
 * SkeletonPulse genérico
 */
export function SkeletonPulse({ className = '' }: SkeletonProps) {
  return (
    <div className={`animate-pulse bg-surface-container-high rounded-md ${className}`} />
  );
}

/**
 * SkeletonCard - Padrão de placeholders para blocos grandes de informação
 */
export function SkeletonCard({ className = '' }: SkeletonProps) {
  return (
    <div className={`bg-surface p-4 rounded-xl border border-outline-variant/30 ${className}`}>
      <div className="flex items-center gap-4 mb-4">
        <SkeletonPulse className="w-12 h-12 rounded-full" />
        <div className="flex-1 space-y-2">
          <SkeletonPulse className="h-4 w-1/2" />
          <SkeletonPulse className="h-3 w-1/3 bg-surface-container" />
        </div>
      </div>
      <div className="space-y-2">
        <SkeletonPulse className="h-3 w-full bg-surface-container" />
        <SkeletonPulse className="h-3 w-5/6 bg-surface-container" />
      </div>
    </div>
  );
}

/**
 * SkeletonList - Padrão para Listas (ex: Listas de Membros)
 */
export function SkeletonList({ items = 3 }: { items?: number }) {
  return (
    <div className="flex flex-col gap-3">
      {Array.from({ length: items }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 p-3 bg-surface rounded-xl border border-outline-variant/30">
          <SkeletonPulse className="w-10 h-10 rounded-full" />
          <div className="flex-1 space-y-2">
            <SkeletonPulse className="h-4 w-2/3" />
            <SkeletonPulse className="h-3 w-1/2 bg-surface-container" />
          </div>
          <SkeletonPulse className="h-6 w-16 rounded-full" />
        </div>
      ))}
    </div>
  );
}

/**
 * SkeletonPage - Padrão para carregamento de páginas inteiras
 */
export function SkeletonPage({ className = '' }: SkeletonProps) {
  return (
    <div className={`p-4 md:p-6 space-y-6 ${className}`}>
      {/* Header Skeleton */}
      <div className="flex items-center justify-between mb-8">
        <div className="space-y-2 w-1/3">
          <SkeletonPulse className="h-8 w-full" />
          <SkeletonPulse className="h-4 w-2/3 bg-surface-container" />
        </div>
        <SkeletonPulse className="w-10 h-10 rounded-xl" />
      </div>

      {/* Grid Skeleton */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <SkeletonCard />
        <SkeletonCard className="hidden sm:block" />
        <SkeletonCard className="hidden lg:block" />
      </div>

      {/* List Skeleton */}
      <div className="mt-8">
        <div className="mb-4">
          <SkeletonPulse className="h-6 w-1/4" />
        </div>
        <SkeletonList items={4} />
      </div>
    </div>
  );
}
