"use client";

import { useEffect, useId, useRef, useState } from "react";

export type AreaChartPoint = {
  label: string;
  value: number;
};

type AreaChartProps = {
  data: AreaChartPoint[];
  // Nama seri untuk tooltip, misalnya "Pemasukan".
  seriesName: string;
  formatValue: (value: number) => string;
  // Label ringkas untuk sumbu Y, misalnya 1500000 menjadi "1,5 jt".
  formatAxis: (value: number) => string;
};

// Jarak minimum antar label sumbu X sebelum sebagian disembunyikan.
const MIN_LABEL_GAP = 55;

const padding = { top: 13, right: 13, bottom: 34, left: 55 };

// Membulatkan batas atas sumbu ke angka yang enak dibaca.
function niceMax(value: number) {
  if (value <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const step =
    [1, 2, 2.5, 5, 10].find((candidate) => candidate * magnitude >= value) ??
    10;
  return step * magnitude;
}

// Grafik garis satu seri dengan isian halus, garis bidik, dan tooltip saat disentuh.
export function AreaChart({
  data,
  seriesName,
  formatValue,
  formatAxis,
}: AreaChartProps) {
  const gradientId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  // Grafik mengisi wadahnya: lebar dan tinggi diukur dari elemen pembungkus.
  const [{ width, height }, setSize] = useState({ width: 0, height: 0 });
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) =>
      setSize({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      }),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const max = niceMax(Math.max(...data.map((point) => point.value)));
  const plotWidth = Math.max(0, width - padding.left - padding.right);
  const plotHeight = height - padding.top - padding.bottom;
  const x = (index: number) =>
    padding.left +
    (data.length === 1
      ? plotWidth / 2
      : (index / (data.length - 1)) * plotWidth);
  const y = (value: number) =>
    padding.top + plotHeight - (value / max) * plotHeight;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => ratio * max);
  // Di layar sempit hanya sebagian label tanggal yang ditampilkan, dihitung mundur dari hari terakhir.
  const labelStep = Math.max(
    1,
    Math.ceil(MIN_LABEL_GAP / (plotWidth / Math.max(1, data.length - 1) || 1)),
  );

  const line = data
    .map(
      (point, index) =>
        `${index === 0 ? "M" : "L"}${x(index)},${y(point.value)}`,
    )
    .join(" ");
  const area = `${line} L${x(data.length - 1)},${y(0)} L${x(0)},${y(0)} Z`;
  const active = activeIndex === null ? null : data[activeIndex];

  function handlePointer(event: React.PointerEvent<SVGRectElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - bounds.left) / bounds.width;
    const index = Math.round(ratio * (data.length - 1));
    setActiveIndex(Math.min(data.length - 1, Math.max(0, index)));
  }

  return (
    <div ref={containerRef} className="relative min-h-[17.5rem] flex-1">
      {width > 0 ? (
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={`Grafik ${seriesName}`}
          className="absolute inset-0"
        >
          <defs>
            <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.18" />
              <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
            </linearGradient>
          </defs>

          {ticks.map((tick) => (
            <g key={tick}>
              <line
                x1={padding.left}
                x2={width - padding.right}
                y1={y(tick)}
                y2={y(tick)}
                stroke="var(--border)"
                strokeDasharray={tick === 0 ? undefined : "4 4"}
              />
              <text
                x={padding.left - 13}
                y={y(tick)}
                textAnchor="end"
                dominantBaseline="middle"
                className="fill-muted-foreground text-xs"
              >
                {formatAxis(tick)}
              </text>
            </g>
          ))}

          {data.map((point, index) =>
            (data.length - 1 - index) % labelStep !== 0 ? null : (
              <text
                key={point.label}
                x={x(index)}
                y={height - 8}
                textAnchor={
                  index === 0
                    ? "start"
                    : index === data.length - 1
                      ? "end"
                      : "middle"
                }
                className="fill-muted-foreground text-xs"
              >
                {point.label}
              </text>
            ),
          )}

          <path d={area} fill={`url(#${gradientId})`} className="animate-fade [animation-delay:400ms]" />
          <path
            d={line}
            fill="none"
            stroke="var(--primary)"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            // Garis digambar dari kiri ke kanan saat pertama muncul.
            pathLength={1}
            strokeDasharray={1}
            className="animate-draw"
          />

          {activeIndex !== null && active ? (
            <g>
              <line
                x1={x(activeIndex)}
                x2={x(activeIndex)}
                y1={padding.top}
                y2={y(0)}
                stroke="var(--muted-foreground)"
                strokeDasharray="4 4"
              />
              <circle
                cx={x(activeIndex)}
                cy={y(active.value)}
                r={5}
                fill="var(--primary)"
                stroke="var(--card)"
                strokeWidth={2}
              />
            </g>
          ) : null}

          {/* Area sentuh menutup seluruh bidang grafik, lebih besar dari garisnya. */}
          <rect
            x={padding.left}
            y={padding.top}
            width={plotWidth}
            height={plotHeight}
            fill="transparent"
            onPointerMove={handlePointer}
            onPointerDown={handlePointer}
            onPointerLeave={() => setActiveIndex(null)}
          />
        </svg>
      ) : null}

      {activeIndex !== null && active ? (
        <div
          className="pointer-events-none absolute z-10 flex -translate-x-1/2 -translate-y-full flex-col gap-0.5 rounded-lg bg-card px-fib-2 py-fib-1 text-xs whitespace-nowrap shadow-lg ring-1 ring-black/10"
          style={{
            left: Math.min(
              Math.max(x(activeIndex), 80),
              Math.max(80, width - 80),
            ),
            top: y(active.value) - 13,
          }}
        >
          <span className="text-muted-foreground">{active.label}</span>
          <span>
            {seriesName}{" "}
            <span className="font-semibold">{formatValue(active.value)}</span>
          </span>
        </div>
      ) : null}

      {/* Versi tabel untuk pembaca layar. */}
      <table className="sr-only">
        <caption>{seriesName} per hari</caption>
        <tbody>
          {data.map((point) => (
            <tr key={point.label}>
              <th scope="row">{point.label}</th>
              <td>{formatValue(point.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
