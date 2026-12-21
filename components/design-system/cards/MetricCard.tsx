import React from "react";
import { Card, CardProps } from "./Card";
import { MaterialSymbol } from "../icons/MaterialSymbol";
import { cn } from "@/lib/utils";

interface MetricCardProps extends Omit<CardProps, "children"> {
  icon?: string;
  value: React.ReactNode;
  label: string;
  description?: string;
  trend?: "up" | "down" | "neutral";
  trendValue?: string;
  valueClassName?: string;
}

/**
 * ==================================================
 * METRIC CARD
 * ==================================================
 * Uso: Exibição limpa de indicadores numéricos (Participantes, Reuniões).
 * Estrutura: Label (Pequeno) -> Número (Grande) -> Descrição.
 */
export function MetricCard({
  icon,
  value,
  label,
  description,
  trend,
  trendValue,
  className,
  valueClassName,
  ...props
}: MetricCardProps) {
  const getTrendColor = () => {
    switch (trend) {
      case "up":
        return "text-success-deep";
      case "down":
        return "text-error-deep";
      case "neutral":
        return "text-on-surface-variant";
      default:
        return "text-on-surface-variant";
    }
  };

  const getTrendIcon = () => {
    switch (trend) {
      case "up":
        return "trending_up";
      case "down":
        return "trending_down";
      case "neutral":
        return "trending_flat";
      default:
        return null;
    }
  };

  return (
    <Card
      className={cn("p-3 flex flex-col gap-1", className)}
      isClickable={props.isClickable ?? Boolean(props.onClick)}
      {...props}
    >
      <div className="flex justify-between items-start">
        <span className="text-xs sm:text-sm font-medium text-on-surface-variant leading-tight">
          {label}
        </span>
        {icon && (
          <div className="w-8 h-8 rounded-full bg-primary-container/50 flex items-center justify-center shrink-0">
            <MaterialSymbol
              name={icon}
              size={20}
              className="text-primary-hover"
            />
          </div>
        )}
      </div>

      <div>
        <span
          className={cn(
            "text-xl font-bold text-on-surface tracking-tight tabular-nums",
            valueClassName
          )}
        >
          {value}
        </span>
      </div>

      {(description || trendValue) && (
        <div className="flex items-center gap-1.5 mt-1">
          {trend && (
            <MaterialSymbol
              name={getTrendIcon()!}
              size={16}
              className={getTrendColor()}
            />
          )}
          <span className="text-[11px] sm:text-xs text-on-surface-variant flex-1 line-clamp-2 leading-snug">
            {trendValue && (
              <span className={cn("font-medium mr-1", getTrendColor())}>
                {trendValue}
              </span>
            )}
            {description}
          </span>
        </div>
      )}
    </Card>
  );
}
