"use client";

import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { motionVariants, transitions } from '@/lib/design-system/motion';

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

  // Acessibilidade: instantâneo sem slide se usuário prefere menos movimento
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
export function PressFeedback({ children, className = '' }: { children: React.ReactNode, className?: string }) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      whileTap={prefersReducedMotion ? {} : { scale: 0.98 }}
      whileHover={prefersReducedMotion ? {} : { backgroundColor: 'var(--color-surface-container-low)' }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * AnimatedNumber - Componente futuro (especificação)
 * Regras: 
 * - Animação curta (duration-normal).
 * - Usar framer-motion/useSpring ou useTransform no futuro.
 * - Respeitar useReducedMotion (pular para valor final).
 */
export function AnimatedNumberSpec({ value }: { value: number }) {
  // Spec implementation
  return <span>{value}</span>;
}
