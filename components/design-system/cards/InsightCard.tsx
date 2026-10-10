import React from "react";
import { Card, CardProps } from "./Card";
import { MaterialSymbol } from "@/components/design-system";
import { cn } from "@/lib/utils";

interface InsightCardProps extends Omit<CardProps, "children"> {
  icon: string;
  title: string;
  description: string;
  action?: React.ReactNode;
  intent?: "info" | "success" | "warning" | "primary";
}

/**
 * ==================================================
 * INSIGHT CARD
 * ==================================================
 * Uso: Informações de destaque para ajudar o líder. Não parece erro ou alerta fatal.
 * Ex: Sugestões de acompanhamento, padrões observados.
 */
export function InsightCard({
  icon,
  title,
  description,
  action,
  intent = "primary",
  className,
  ...props
}: InsightCardProps) {
  const getIntentStyles = () => {
    switch (intent) {
      case "info":
        return {
          bg: "bg-info-container/20 border-info-container/50",
          iconBg: "bg-info-container",
          iconColor: "text-info-deep",
        };
      case "success":
        return {
          bg: "bg-success-container/20 border-success-container/50",
          iconBg: "bg-success-container",
          iconColor: "text-success-deep",
        };
      case "warning":
        return {
          bg: "bg-warning-container/20 border-warning-container/50",
          iconBg: "bg-warning-container",
          iconColor: "text-warning-deep",
        };
      case "primary":
      default:
        return {
          bg: "bg-primary-container/20 border-primary-container/50",
          iconBg: "bg-primary-container",
          iconColor: "text-primary-hover",
        };
    }
  };

  const styles = getIntentStyles();

  return (
    <Card
      className={cn("p-3 border", styles.bg, className)}
      variant="default" // always keeps the base shadow/radius
      isClickable={props.isClickable ?? Boolean(props.onClick)}
      {...props}
    >
      <div className="flex items-start gap-3">
        <div
          className={cn(
            "w-8 h-8 sm:w-10 sm:h-10 rounded-full flex items-center justify-center shrink-0",
            styles.iconBg,
          )}
        >
          <MaterialSymbol name={icon} size={20} className={styles.iconColor} />
        </div>
        <div className="flex-1 min-w-0">
          <h4 className="text-sm font-semibold text-on-surface leading-tight mb-0.5">
            {title}
          </h4>
          <p className="text-xs text-on-surface-variant leading-snug">
            {description}
          </p>
          {action && <div className="mt-2">{action}</div>}
        </div>
      </div>
    </Card>
  );
}
