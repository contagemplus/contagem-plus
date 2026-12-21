import React from "react";
import { StatusChip } from "@/components/design-system";

interface ScopeBadgeProps {
  label: string;
  icon?: string;
}

/**
 * Etiqueta discreta para sinalizar quando um card utiliza um escopo temporal diferente do seletor global.
 */
export function ScopeBadge({ label, icon = "schedule" }: ScopeBadgeProps) {
  return <StatusChip label={label} icon={icon} variant="neutral" size="sm" />;
}
