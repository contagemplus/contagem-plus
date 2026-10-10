// lib/design-system/motion.ts
import { Transition, Variants } from 'motion/react';

/**
 * ==================================================
 * TOKENS DE DURAÇÃO
 * ==================================================
 * 
 * fast: 150ms - Mudanças de cor, hover, chips, pequenos feedbacks.
 * normal: 250ms - Cards, menus, tooltips, bottom sheets.
 * slow: 400ms - Entradas maiores, transições de página, gráficos.
 */
export const duration = {
  fast: 0.15,
  normal: 0.25,
  slow: 0.4,
};

/**
 * ==================================================
 * CURVAS DE ANIMAÇÃO (Easing)
 * ==================================================
 * Padrões inspirados no Material Design 3 e motion principles modernos.
 */
export const easing = {
  // standard: Movimentos comuns de ponto a ponto.
  standard: [0.2, 0.0, 0, 1.0] as [number, number, number, number],
  
  // emphasized: Ações importantes que chamam atenção (bounce bem sutil).
  emphasized: [0.2, 0.0, 0, 1.0] as [number, number, number, number], // Fica mais pronunciado ajustando duration
  
  // decelerate: Elementos entrando na tela (começa rápido, termina lento).
  decelerate: [0.0, 0.0, 0.2, 1.0] as [number, number, number, number],
  
  // accelerate: Elementos saindo da tela (começa lento, sai rápido).
  accelerate: [0.4, 0.0, 1.0, 1.0] as [number, number, number, number],
};

/**
 * ==================================================
 * TRANSIÇÕES PREDEFINIDAS
 * ==================================================
 */
export const transitions = {
  fast: { duration: duration.fast, ease: easing.standard } as Transition,
  normal: { duration: duration.normal, ease: easing.standard } as Transition,
  slow: { duration: duration.slow, ease: easing.standard } as Transition,
  
  // Específicos para componentes
  cardEntry: { duration: duration.normal, ease: easing.decelerate } as Transition,
  modalEntry: { duration: duration.normal, ease: easing.decelerate } as Transition,
  bottomSheetEntry: { duration: 0.3, ease: easing.decelerate } as Transition,
  bottomSheetExit: { duration: 0.25, ease: easing.accelerate } as Transition,
};

/**
 * ==================================================
 * PADRÕES DE VARIANTS PARA FRAMER MOTION
 * ==================================================
 */
export const motionVariants = {
  // Padrão de Cards (translateY: 8px -> 0, opacity 0 -> 1)
  cardEnter: {
    hidden: { opacity: 0, y: 8 },
    visible: { opacity: 1, y: 0, transition: transitions.cardEntry }
  } as Variants,
  
  // Padrão Modal (scale: 0.96 -> 1, opacity 0 -> 1)
  modalEnter: {
    hidden: { opacity: 0, scale: 0.96 },
    visible: { opacity: 1, scale: 1, transition: transitions.modalEntry },
    exit: { opacity: 0, scale: 0.96, transition: { duration: 0.2, ease: easing.accelerate } }
  } as Variants,
  
  // Padrão Bottom Sheet (translateY: 100% -> 0)
  bottomSheetEnter: {
    hidden: { opacity: 0, y: "100%" },
    visible: { opacity: 1, y: 0, transition: transitions.bottomSheetEntry },
    exit: { opacity: 0, y: "100%", transition: transitions.bottomSheetExit }
  } as Variants
};
