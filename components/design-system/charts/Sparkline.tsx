'use client';

import React, { useMemo } from 'react';
import { scaleLinear } from 'd3-scale';
import { line, curveLinear } from 'd3-shape';

interface SparklineProps {
  values: Array<number | null>;
  width?: number;
  height?: number;
  color?: string;
  domain?: [number, number];
  className?: string;
}

/**
 * Sparkline SVG ultra-leve baseado em d3-scale + d3-shape (sem ResizeObserver).
 * Preserva lacunas (valores null) sem plotar zero.
 */
export function Sparkline({
  values,
  width = 64,
  height = 24,
  color = 'var(--color-primary)',
  domain,
  className,
}: SparklineProps) {
  const pathData = useMemo(() => {
    const valid = values.filter((v): v is number => v !== null && Number.isFinite(v));
    if (valid.length === 0) return { path: null, lastPoint: null };

    const minVal = domain ? domain[0] : Math.min(...valid);
    const maxVal = domain ? domain[1] : Math.max(...valid);
    const pad = maxVal === minVal ? 1 : 0;

    const x = scaleLinear()
      .domain([0, Math.max(1, values.length - 1)])
      .range([2, width - 2]);

    const y = scaleLinear()
      .domain([minVal - pad, maxVal + pad])
      .range([height - 3, 3]);

    const pathGenerator = line<number | null>()
      .defined((d): d is number => d !== null && Number.isFinite(d))
      .x((_, idx) => x(idx))
      .y((d) => y(d as number))
      .curve(curveLinear);

    const path = pathGenerator(values);

    let lastPoint: { cx: number; cy: number } | null = null;
    for (let i = values.length - 1; i >= 0; i--) {
      const v = values[i];
      if (v !== null && Number.isFinite(v)) {
        lastPoint = { cx: x(i), cy: y(v) };
        break;
      }
    }

    return { path, lastPoint };
  }, [values, width, height, domain]);

  if (!pathData.path) {
    return (
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        aria-hidden="true"
        className={className}
      >
        <line
          x1={2}
          y1={height / 2}
          x2={width - 2}
          y2={height / 2}
          stroke="var(--color-outline-variant)"
          strokeWidth={1.5}
          strokeDasharray="2 2"
        />
      </svg>
    );
  }

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
      className={className}
    >
      <path
        d={pathData.path}
        fill="none"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {pathData.lastPoint && (
        <circle
          cx={pathData.lastPoint.cx}
          cy={pathData.lastPoint.cy}
          r={2.2}
          fill={color}
        />
      )}
    </svg>
  );
}
