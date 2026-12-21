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
  micro: 0.08,
  fast: 0.15,
  normal: 0.25,
  medium: 0.35,
  slow: 0.4,
};

/**
 * ==================================================
 * CURVAS DE ANIMAÇÃO (Easing)
 * ==================================================
 * Padrões inspirados no Material Design 3 e motion principles modernos (smooth-out).
 */
export const easing = {
  // standard / smoothOut: desaceleração orgânica sem overshoot exagerado.
  standard: [0.22, 1, 0.36, 1] as [number, number, number, number],

  // emphasized: Ações importantes com presença calma.
  emphasized: [0.22, 1, 0.36, 1] as [number, number, number, number],

  // decelerate: Elementos entrando na tela (começa rápido, termina suave).
  decelerate: [0.22, 1, 0.36, 1] as [number, number, number, number],

  // accelerate: Elementos saindo da tela (saída mais ágil que a entrada).
  accelerate: [0.4, 0, 1, 1] as [number, number, number, number],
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

  // Específicos para componentes (assimetria: saída mais rápida que a entrada)
  cardEntry: { duration: duration.normal, ease: easing.decelerate } as Transition,
  modalEntry: { duration: duration.normal, ease: easing.decelerate } as Transition,
  modalExit: { duration: duration.fast, ease: easing.accelerate } as Transition,
  dropdownEntry: { duration: duration.normal, ease: easing.decelerate } as Transition,
  dropdownExit: { duration: duration.fast, ease: easing.accelerate } as Transition,
  bottomSheetEntry: { duration: 0.38, ease: easing.decelerate } as Transition,
  bottomSheetExit: { duration: 0.26, ease: easing.accelerate } as Transition,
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
    visible: { opacity: 1, y: 0, transition: transitions.cardEntry },
  } as Variants,

  // Padrão Modal (scale: 0.96 -> 1, saída mais rápida: 150ms)
  modalEnter: {
    hidden: { opacity: 0, scale: 0.96 },
    visible: { opacity: 1, scale: 1, transition: transitions.modalEntry },
    exit: { opacity: 0, scale: 0.97, transition: transitions.modalExit },
  } as Variants,

  // Padrão Bottom Sheet (translateY: 100% -> 0)
  bottomSheetEnter: {
    hidden: { opacity: 0, y: "100%" },
    visible: { opacity: 1, y: 0, transition: transitions.bottomSheetEntry },
    exit: { opacity: 0, y: "100%", transition: transitions.bottomSheetExit },
  } as Variants,
};
