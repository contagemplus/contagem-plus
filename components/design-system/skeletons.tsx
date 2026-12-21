'use client';

import React, { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

/**
 * ==================================================
 * SKELETONS, SHIMMER E LOADERS SEM SPINNER — CONTAGEM+
 * ==================================================
 */

export const DEFAULT_LOADING_DELAY_MS = 250;

/**
 * useDelayedVisibility — mantém carregamento oculto enquanto durar menos que `delayMs`
 * (padrão 250ms), evitando piscadas em navegações ou leituras rápidas.
 */
export function useDelayedVisibility(
  active: boolean,
  delayMs: number = DEFAULT_LOADING_DELAY_MS
): boolean {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!active || delayMs <= 0) {
      return;
    }

    const timer = window.setTimeout(() => {
      setVisible(true);
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
      setVisible(false);
    };
  }, [active, delayMs]);

  if (!active) return false;
  if (delayMs <= 0) return true;
  return visible;
}

interface DelayedFallbackProps {
  delayMs?: number;
  placeholder?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

/**
 * DelayedFallback — atrasa a exibição de indicadores de fallback (como dynamic() loading)
 * até ultrapassar `delayMs` (250ms por padrão), mantendo opcionalmente um espaço neutro.
 */
export function DelayedFallback({
  delayMs = DEFAULT_LOADING_DELAY_MS,
  placeholder = null,
  children,
  className,
}: DelayedFallbackProps) {
  const isVisible = useDelayedVisibility(true, delayMs);

  if (!isVisible) {
    return <>{placeholder}</>;
  }

  return (
    <div className={cn(delayMs > 0 && 't-skeleton-fade-in', className)}>
      {children}
    </div>
  );
}

interface SkeletonProps {
  className?: string;
}

/**
 * SkeletonPulse genérico — pulso suave calibrado (14-skeleton-reveal)
 */
export function SkeletonPulse({ className = '' }: SkeletonProps) {
  return (
    <div
      className={cn(
        't-skel-pulse bg-surface-container-high rounded-md',
        className
      )}
    />
  );
}

/**
 * ShimmerText — texto de carregamento/estado com varredura luminosa discreta (15-shimmer-text).
 * Substitui textos estáticos "Carregando..." sem precisar de círculos giratórios.
 */
interface ShimmerTextProps {
  children: string;
  tone?: 'default' | 'on-primary';
  className?: string;
  as?: 'span' | 'p' | 'div';
}

export function ShimmerText({
  children,
  tone = 'default',
  className,
  as: Component = 'span',
}: ShimmerTextProps) {
  return (
    <Component
      className={cn(
        't-shimmer',
        tone === 'on-primary' && 'is-on-primary',
        className
      )}
      data-text={children}
    >
      {children}
    </Component>
  );
}

/**
 * MatrixLoader — loader compacto 4×4 de pontos 2px/3px (31-matrix-loader).
 * Ideal para botões e estados inline onde um círculo giratório seria ruidoso.
 */
interface MatrixLoaderProps {
  variant?: 'scan' | 'pulse' | 'orbit' | 'twinkle';
  size?: 'sm' | 'md';
  rounded?: boolean;
  label?: string;
  className?: string;
}

const MATRIX_CORNERS = new Set([0, 3, 12, 15]);
const MATRIX_RING = [1, 2, 7, 11, 14, 13, 8, 4];
const MATRIX_INNER = new Set([5, 6, 9, 10]);
const MATRIX_TWINKLE = [7, 2, 11, 5, 14, 9, 0, 12, 3, 15, 6, 10, 13, 1, 8, 4];
const MATRIX_CYCLE_MS = 1200;

function getMatrixDotProps(
  idx: number,
  variant: MatrixLoaderProps['variant'],
  rounded: boolean
): { isGap?: boolean; isStatic?: boolean; delayMs?: number } {
  if (rounded && MATRIX_CORNERS.has(idx)) {
    return { isGap: true };
  }
  const col = idx % 4;
  if (variant === 'pulse') {
    const ring = MATRIX_INNER.has(idx) ? 0 : 1;
    return { delayMs: Math.round(ring * (MATRIX_CYCLE_MS * 0.16)) };
  }
  if (variant === 'orbit') {
    const k = MATRIX_RING.indexOf(idx);
    if (k === -1) return { isStatic: true };
    return { delayMs: Math.round(k * (MATRIX_CYCLE_MS / 8)) };
  }
  if (variant === 'twinkle') {
    return { delayMs: Math.round(MATRIX_TWINKLE[idx] * (MATRIX_CYCLE_MS / 16)) };
  }
  return { delayMs: Math.round(col * (MATRIX_CYCLE_MS / 10)) };
}

export function MatrixLoader({
  variant = 'scan',
  size = 'sm',
  rounded = true,
  label,
  className,
}: MatrixLoaderProps) {
  return (
    <span
      className={cn('t-matrix', className)}
      data-size={size}
      role={label ? 'status' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {Array.from({ length: 16 }).map((_, idx) => {
        const dot = getMatrixDotProps(idx, variant, rounded);
        return (
          <i
            key={idx}
            className={cn(
              dot.isGap && 'is-gap',
              dot.isStatic && 'is-static'
            )}
            style={
              dot.delayMs !== undefined
                ? ({ '--d': dot.delayMs } as React.CSSProperties)
                : undefined
            }
          />
        );
      })}
    </span>
  );
}

/**
 * SkeletonReveal — exibe o placeholder durante carregamento e revela o conteúdo real
 * com cross-fade e cross-blur suaves (14-skeleton-reveal), sem salto de layout.
 * Aguarda `delayMs` (250ms por padrão) antes de exibir o skeleton para não piscar.
 */
interface SkeletonRevealProps {
  isLoading: boolean;
  skeleton: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  delayMs?: number;
}

export function SkeletonReveal({
  isLoading,
  skeleton,
  children,
  className,
  delayMs = DEFAULT_LOADING_DELAY_MS,
}: SkeletonRevealProps) {
  const isSkeletonVisible = useDelayedVisibility(isLoading, delayMs);
  const [hadSkeleton, setHadSkeleton] = useState(isLoading && delayMs <= 0);
  const [settled, setSettled] = useState(!isLoading);

  useEffect(() => {
    if (isSkeletonVisible) {
      setHadSkeleton(true);
      setSettled(false);
      return;
    }
    if (!isLoading) {
      if (!hadSkeleton) {
        setSettled(true);
        return;
      }
      const timer = window.setTimeout(() => {
        setSettled(true);
        setHadSkeleton(false);
      }, 420);
      return () => window.clearTimeout(timer);
    }
  }, [isLoading, isSkeletonVisible, hadSkeleton]);

  if (isLoading && !isSkeletonVisible) {
    return null;
  }

  if (!isLoading && (settled || !hadSkeleton)) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div
      className={cn(
        't-skel-host',
        !isLoading && 'is-revealed',
        className
      )}
      aria-busy={isLoading}
    >
      <div
        className={cn(
          't-skel-layer-skeleton',
          delayMs > 0 && 't-skeleton-fade-in'
        )}
        aria-hidden={!isLoading}
      >
        {skeleton}
      </div>
      {!isLoading && (
        <div className="t-skel-layer-content">
          {children}
        </div>
      )}
    </div>
  );
}

/**
 * SkeletonCard - Padrão de placeholders para blocos grandes de informação
 */
export function SkeletonCard({ className = '' }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={`bg-surface p-4 rounded-xl border border-outline-variant/30 ${className}`}
    >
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
    <div aria-hidden="true" className="flex flex-col gap-3">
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

interface SkeletonPageProps extends SkeletonProps {
  delayMs?: number;
}

/**
 * SkeletonPage - Padrão para carregamento de páginas inteiras
 * Aguarda `delayMs` (250ms por padrão) para evitar piscar em carregamentos rápidos.
 */
export function SkeletonPage({
  className = '',
  delayMs = DEFAULT_LOADING_DELAY_MS,
}: SkeletonPageProps) {
  const isVisible = useDelayedVisibility(true, delayMs);

  if (!isVisible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={cn(
        'w-full max-w-5xl mx-auto space-y-6',
        delayMs > 0 && 't-skeleton-fade-in',
        className
      )}
    >
      <span className="sr-only">Carregando conteúdo</span>
      <div aria-hidden="true" className="space-y-6">
        <div className="flex items-center justify-between mb-8">
          <div className="space-y-2 w-1/3 min-w-[160px]">
            <SkeletonPulse className="h-8 w-full" />
            <SkeletonPulse className="h-4 w-2/3 bg-surface-container" />
          </div>
          <SkeletonPulse className="w-10 h-10 rounded-full" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <SkeletonCard />
          <SkeletonCard className="hidden sm:block" />
          <SkeletonCard className="hidden lg:block" />
        </div>

        <div className="mt-8">
          <div className="mb-4">
            <SkeletonPulse className="h-6 w-1/4 min-w-[120px]" />
          </div>
          <SkeletonList items={4} />
        </div>
      </div>
    </div>
  );
}

/**
 * RouteLoadingView — tela de carregamento estruturada para troca de página (sem spinner circular).
 * Combina um aviso discreto com MatrixLoader + ShimmerText e esqueleto fiel ao layout.
 * Aguarda `delayMs` (250ms por padrão) para não piscar a tela em trocas rápidas.
 */
interface RouteLoadingViewProps {
  title?: string;
  variant?: 'page' | 'list' | 'detail';
  className?: string;
  delayMs?: number;
}

export function RouteLoadingView({
  title = 'Carregando...',
  variant = 'page',
  className,
  delayMs = DEFAULT_LOADING_DELAY_MS,
}: RouteLoadingViewProps) {
  const isVisible = useDelayedVisibility(true, delayMs);

  if (!isVisible) return null;

  return (
    <div
      className={cn(
        'w-full space-y-4',
        delayMs > 0 && 't-skeleton-fade-in',
        className
      )}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="flex items-center gap-2.5 px-1 text-sm font-medium text-on-surface-variant">
        <MatrixLoader variant="scan" size="sm" className="text-primary" />
        <ShimmerText>{title}</ShimmerText>
      </div>

      {variant === 'list' ? (
        <SkeletonList items={5} />
      ) : variant === 'detail' ? (
        <div className="space-y-4">
          <SkeletonCard />
          <SkeletonList items={3} />
        </div>
      ) : (
        <SkeletonPage className="" delayMs={0} />
      )}
    </div>
  );
}
