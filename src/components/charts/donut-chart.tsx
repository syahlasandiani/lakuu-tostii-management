"use client";

import { useState } from "react";

import { cn } from "@/lib/utils";

export type DonutSegment = {
  label: string;
  value: number;
  // Warna mengikuti seri, bukan urutannya: tiap label selalu memakai warna yang sama.
  color: string;
};

type DonutChartProps = {
  segments: DonutSegment[];
  totalLabel: string;
  formatValue: (value: number) => string;
  // Angka ringkas di tengah lingkaran.
  formatCenter: (value: number) => string;
};

const SIZE = 210;
const STROKE = 21;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
// Celah 2 px antar potongan supaya batasnya tidak bergantung pada warna saja.
const GAP = 2;

export function DonutChart({ segments, totalLabel, formatValue, formatCenter }: DonutChartProps) {
  const [activeLabel, setActiveLabel] = useState<string | null>(null);
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);
  const active = segments.find((segment) => segment.label === activeLabel) ?? null;
  const visible = segments.filter((segment) => segment.value > 0);

  let offset = 0;
  const arcs = visible.map((segment) => {
    const length = (segment.value / total) * CIRCUMFERENCE;
    const arc = { segment, length: Math.max(0, length - GAP), offset };
    offset += length;
    return arc;
  });

  return (
    <div className="flex flex-col items-center gap-fib-3">
      <div className="relative" style={{ width: SIZE, height: SIZE }}>
        <svg
          width={SIZE}
          height={SIZE}
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          role="img"
          aria-label={`${totalLabel}: ${formatValue(total)}`}
          className="-rotate-90 animate-fade"
        >
          {total === 0 ? (
            <circle
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={RADIUS}
              fill="none"
              stroke="var(--border)"
              strokeWidth={STROKE}
            />
          ) : (
            arcs.map(({ segment, length, offset: start }) => (
              <circle
                key={segment.label}
                cx={SIZE / 2}
                cy={SIZE / 2}
                r={RADIUS}
                fill="none"
                stroke={segment.color}
                strokeWidth={STROKE}
                strokeDasharray={`${length} ${CIRCUMFERENCE - length}`}
                strokeDashoffset={-start}
                className={cn(
                  "transition-opacity",
                  activeLabel !== null && activeLabel !== segment.label && "opacity-30",
                )}
                onPointerEnter={() => setActiveLabel(segment.label)}
                onPointerLeave={() => setActiveLabel(null)}
              />
            ))
          )}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-xl font-semibold">
            {formatCenter(active ? active.value : total)}
          </span>
          <span className="text-xs text-muted-foreground">
            {active ? active.label : totalLabel}
          </span>
        </div>
      </div>

      {/* Legenda sekaligus daftar nilai: identitas tidak hanya lewat warna. */}
      <ul className="flex w-full flex-col">
        {segments.map((segment) => (
          <li
            key={segment.label}
            onPointerEnter={() => setActiveLabel(segment.label)}
            onPointerLeave={() => setActiveLabel(null)}
            className="flex items-center justify-between gap-fib-2 border-b py-fib-1 text-sm last:border-0"
          >
            <span className="flex items-center gap-fib-1">
              <span
                className="h-3.5 w-1 rounded-full"
                style={{ backgroundColor: segment.color }}
                aria-hidden
              />
              {segment.label}
            </span>
            <span className="flex items-baseline gap-fib-1">
              <span className="font-medium">{formatValue(segment.value)}</span>
              <span className="w-10 text-right text-xs text-muted-foreground">
                {total === 0 ? "0%" : `${Math.round((segment.value / total) * 100)}%`}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
