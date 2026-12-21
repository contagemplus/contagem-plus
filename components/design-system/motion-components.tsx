"use client";

import React, { useCallback, useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { motionVariants, transitions } from '@/lib/design-system/motion';
import { cn } from '@/lib/utils';

/**
 * ==================================================
 * COMPONENTES DE MOTION (UTILITÁRIOS GENÉRICOS)
 * ==================================================
 */

interface MotionWrapperProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}

/**
 * FadeIn genérico para conteúdos
 */
export function FadeIn({ children, className = '', delay = 0 }: MotionWrapperProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ ...transitions.normal, delay: prefersReducedMotion ? 0 : delay }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * SlideUp - Padrão oficial para cards e listas no Contagem+
 */
export function SlideUp({ children, className = '', delay = 0 }: MotionWrapperProps) {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return <FadeIn className={className} delay={delay}>{children}</FadeIn>;
  }

  return (
    <motion.div
      variants={motionVariants.cardEnter}
      initial="hidden"
      animate="visible"
      transition={{ delay }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * ScaleIn - Padrão oficial para modais e popups
 */
export function ScaleIn({ children, className = '', delay = 0 }: MotionWrapperProps) {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return <FadeIn className={className} delay={delay}>{children}</FadeIn>;
  }

  return (
    <motion.div
      variants={motionVariants.modalEnter}
      initial="hidden"
      animate="visible"
      exit="exit"
      transition={{ delay }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * PressFeedback - Wrapper para elementos interativos e cards
 */
export function PressFeedback({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      whileTap={prefersReducedMotion ? {} : { scale: 0.98 }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * AnimatedNumberSpec - Mantido por compatibilidade com referências legadas.
 */
export function AnimatedNumberSpec({ value }: { value: number }) {
  return <SubtleNumber value={value} />;
}

/**
 * SubtleNumber (36-number-subtle-change) — atualiza dígitos alterados in-place
 * com deslocamento de 0.14em e tabular-nums, sem contagem dramática.
 * 100% SSR-safe: na montagem inicial renderiza o valor puro.
 */
interface SubtleNumberProps {
  value: number;
  format?: (val: number) => string;
  className?: string;
}

interface DigitTransitionState {
  prevNum: number;
  currNum: number;
  prevStr: string;
  currStr: string;
  dir: 1 | -1;
  animating: boolean;
  seq: number;
}

export function SubtleNumber({ value, format, className }: SubtleNumberProps) {
  const formatValue = useCallback(
    (num: number) => (format ? format(num) : String(num)),
    [format]
  );

  const formatted = formatValue(value);
  const [state, setState] = useState<DigitTransitionState>(() => ({
    prevNum: value,
    currNum: value,
    prevStr: formatted,
    currStr: formatted,
    dir: 1,
    animating: false,
    seq: 0,
  }));

  useEffect(() => {
    const nextStr = formatValue(value);
    setState((prev) => {
      if (prev.currStr === nextStr && prev.currNum === value) {
        return prev;
      }
      return {
        prevNum: prev.currNum,
        currNum: value,
        prevStr: prev.currStr,
        currStr: nextStr,
        dir: value >= prev.currNum ? 1 : -1,
        animating: true,
        seq: prev.seq + 1,
      };
    });
  }, [value, formatValue]);

  useEffect(() => {
    if (!state.animating) return;
    const timer = window.setTimeout(() => {
      setState((prev) => (prev.animating ? { ...prev, animating: false, prevStr: prev.currStr } : prev));
    }, 340);
    return () => window.clearTimeout(timer);
  }, [state.animating, state.seq]);

  if (!state.animating) {
    return (
      <span className={cn('t-subtle-number tabular-nums', className)}>
        {formatted}
      </span>
    );
  }

  const sameLen = state.prevStr.length === state.currStr.length;
  const chars = Array.from(state.currStr);

  return (
    <span
      key={state.seq}
      className={cn('t-subtle-number is-animating tabular-nums', className)}
      style={{ '--subtle-dir': state.dir } as React.CSSProperties}
      aria-label={state.currStr}
    >
      {chars.map((ch, idx) => {
        if (sameLen && state.prevStr[idx] === ch) {
          return <React.Fragment key={idx}>{ch}</React.Fragment>;
        }
        return (
          <span key={idx} className="t-subtle-slot">
            {sameLen && (
              <span className="t-subtle-old" aria-hidden="true">
                {state.prevStr[idx]}
              </span>
            )}
            <span className="t-subtle-new">{ch}</span>
          </span>
        );
      })}
    </span>
  );
}

/**
 * StepTransition (08-page-side-by-side) — entrada direcional sutil entre etapas de um fluxo.
 */
interface StepTransitionProps {
  stepKey: string | number;
  direction?: 'forward' | 'backward';
  children: React.ReactNode;
  className?: string;
}

export function StepTransition({
  stepKey,
  direction = 'forward',
  children,
  className,
}: StepTransitionProps) {
  return (
    <div
      key={stepKey}
      className={cn(
        direction === 'backward' ? 't-step-backward' : 't-step-forward',
        className
      )}
    >
      {children}
    </div>
  );
}

/**
 * IconSwap (09-icon-swap) — alterna dois ícones no mesmo espaço sem salto de layout.
 */
interface IconSwapProps {
  active: boolean;
  defaultIcon: React.ReactNode;
  activeIcon: React.ReactNode;
  className?: string;
}

export function IconSwap({
  active,
  defaultIcon,
  activeIcon,
  className,
}: IconSwapProps) {
  return (
    <span
      className={cn('t-icon-swap', className)}
      data-state={active ? 'b' : 'a'}
      aria-hidden="true"
    >
      <span className="t-icon" data-icon="a">
        {defaultIcon}
      </span>
      <span className="t-icon" data-icon="b">
        {activeIcon}
      </span>
    </span>
  );
}

/**
 * TextSwap (04-text-states-swap) — troca suave de rótulo curto de status.
 */
interface TextSwapProps {
  textKey: string;
  children: React.ReactNode;
  className?: string;
}

export function TextSwap({ textKey, children, className }: TextSwapProps) {
  return (
    <span key={textKey} className={cn('t-text-swap-enter', className)}>
      {children}
    </span>
  );
}

/**
 * CopyFeedbackButton — botão acessível (>=44px ou compacto opcional) que copia conteúdo
 * e dá confirmação visual imediata via IconSwap + TextSwap + aria-live.
 */
interface CopyFeedbackButtonProps {
  value: string;
  label?: string;
  copiedLabel?: string;
  ariaLabel?: string;
  onCopied?: () => void;
  variant?: 'icon' | 'pill';
  className?: string;
}

export function CopyFeedbackButton({
  value,
  label = 'Copiar',
  copiedLabel = 'Copiado',
  ariaLabel,
  onCopied,
  variant = 'icon',
  className,
}: CopyFeedbackButtonProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const handleCopy = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      }
      setCopied(true);
      onCopied?.();
    } catch {
      // Clipboard indisponível em contexto restrito
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={ariaLabel || (copied ? copiedLabel : label)}
      className={cn(
        variant === 'pill'
          ? 'inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold border border-outline-variant bg-surface hover:bg-surface-container-low text-on-surface transition-colors cursor-pointer'
          : 'inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-xl text-on-surface-variant hover:text-primary hover:bg-info-container/50 transition-colors cursor-pointer',
        copied && 'text-on-success-container bg-success-container/70 border-success-container',
        className
      )}
    >
      <IconSwap
        active={copied}
        defaultIcon={<span className="material-symbols-outlined text-[18px]">content_copy</span>}
        activeIcon={<span className="material-symbols-outlined text-[18px]">check</span>}
      />
      {variant === 'pill' && (
        <TextSwap textKey={copied ? 'copied' : 'idle'}>
          {copied ? copiedLabel : label}
        </TextSwap>
      )}
      <span className="sr-only" aria-live="polite">
        {copied ? copiedLabel : ''}
      </span>
    </button>
  );
}
