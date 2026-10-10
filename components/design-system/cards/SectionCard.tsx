import React from "react";
import { Card, CardProps } from "./Card";
import { cn } from "@/lib/utils";

interface SectionCardProps extends CardProps {
  title: string;
  description?: string;
  headerAction?: React.ReactNode;
}

/**
 * ==================================================
 * SECTION CARD
 * ==================================================
 * Uso: Agrupar blocos longos de conteúdo em uma única superfície contínua.
 * Ex: Informações detalhadas de um membro, lista de presenças histórica.
 */
export function SectionCard({
  title,
  description,
  headerAction,
  children,
  className,
  ...props
}: SectionCardProps) {
  return (
    <Card className={cn("flex flex-col", className)} {...props}>
      <div className="p-4 md:p-6 border-b border-surface-container flex items-start justify-between gap-4">
        <div>
          <h3 className="typography-title text-on-surface">{title}</h3>
          {description && (
            <p className="typography-body text-sm text-on-surface-variant mt-1">
              {description}
            </p>
          )}
        </div>
        {headerAction && <div className="shrink-0">{headerAction}</div>}
      </div>

      <div className="p-4 md:p-6">{children}</div>
    </Card>
  );
}
