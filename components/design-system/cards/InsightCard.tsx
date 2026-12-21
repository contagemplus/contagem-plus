import React from "react";
import { Card, CardProps } from "./Card";
import { MaterialSymbol } from "../icons/MaterialSymbol";
import { cn } from "@/lib/utils";

interface InsightCardProps extends Omit<CardProps, "children"> {
  icon: string;
  title: string;
  description: string;
  action?: React.ReactNode;
  intent?: "info" | "success" | "warning" | "error" | "primary";
}

/**
 * ==================================================
 * INSIGHT CARD (MD3 SEMANTIC CALLOUT)
 * ==================================================
 * Uso: Informações de destaque, alertas e orientações para ajudar o líder.
 * Fundos suaves com bordas contidas e textos escuros de alto contraste (WCAG 2.2 AA).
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
          bg: "bg-info-container/70 border-info-border/80",
          iconBg: "bg-info-container border border-info-border/70",
          iconColor: "text-on-info-container",
          titleColor: "text-on-surface",
          descColor: "text-on-surface-variant",
        };
      case "success":
        return {
          bg: "bg-success-container/60 border-success-border/80",
          iconBg: "bg-success-container border border-success-border/70",
          iconColor: "text-on-success-container",
          titleColor: "text-on-success-container",
          descColor: "text-on-surface",
        };
      case "warning":
        return {
          bg: "bg-warning-container border-warning-border/80",
          iconBg: "bg-surface border border-warning-border/80",
          iconColor: "text-on-warning-container",
          titleColor: "text-on-warning-container",
          descColor: "text-on-surface",
        };
      case "error":
        return {
          bg: "bg-error-container/75 border-error-border/80",
          iconBg: "bg-surface border border-error-border/70",
          iconColor: "text-on-error-container",
          titleColor: "text-on-error-container",
          descColor: "text-on-surface",
        };
      case "primary":
      default:
        return {
          bg: "bg-primary-container/60 border-primary/25",
          iconBg: "bg-primary-container border border-primary/20",
          iconColor: "text-on-primary-container",
          titleColor: "text-on-surface",
          descColor: "text-on-surface-variant",
        };
    }
  };

  const styles = getIntentStyles();

  return (
    <Card
      className={cn("p-3.5 border", styles.bg, className)}
      variant="default"
      isClickable={props.isClickable ?? Boolean(props.onClick)}
      {...props}
    >
      <div className="flex items-start gap-3">
        <div
          className={cn(
            "w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center shrink-0",
            styles.iconBg
          )}
        >
          <MaterialSymbol name={icon} size={20} className={styles.iconColor} />
        </div>
        <div className="flex-1 min-w-0">
          <h4 className={cn("text-sm font-semibold leading-snug mb-0.5", styles.titleColor)}>
            {title}
          </h4>
          <p className={cn("text-xs sm:text-sm leading-relaxed", styles.descColor)}>
            {description}
          </p>
          {action && <div className="mt-2.5">{action}</div>}
        </div>
      </div>
    </Card>
  );
}
