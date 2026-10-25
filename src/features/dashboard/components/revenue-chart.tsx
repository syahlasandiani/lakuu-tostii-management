"use client";

import { useState } from "react";

import { formatCompactRupiah, formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";

export type RevenuePoint = {
  date: string;
  // Label sumbu, misalnya "18 Okt" atau "Hari ini".
  label: string;
  // Tanggal lengkap untuk tooltip, misalnya "18 Oktober 2026".
  longLabel: string;
  total: number;
  outlets: { name: string; amount: number | null }[];
};

// Turunan maroon yang lolos pemeriksaan warna grafik (kecerahan, kontras terhadap latar putih).
const SERIES = "#a8323e";
const HEIGHT = 220;

// Batas atas sumbu yang bulat: 1, 2, 2,5, atau 5 kali pangkat sepuluh.
function niceMax(value: number) {
  if (value <= 0) return 1_000_000;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find((factor) => factor * power >= value)!;
  return step * power;
}

// Grafik pemasukan harian semua outlet (satu garis, total). Rincian per outlet ada di tooltip.
// Garis dan area digambar SVG yang merentang; teks dan titik memakai HTML supaya tidak ikut
// meregang.
export function RevenueChart({ points }: { points: RevenuePoint[] }) {
  const [active, setActive] = useState<number | null>(null);
  const max = niceMax(Math.max(...points.map((point) => point.total)));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((fraction) => fraction * max);
  // Setiap hari menempati satu lajur sama lebar; titiknya di tengah lajur, tepat di atas tanggalnya.
  const x = (index: number) => ((index + 0.5) / points.length) * 100;
  const y = (value: number) => 100 - (value / max) * 100;
  const line = points.map((point, index) => `${x(index)},${y(point.total)}`).join(" ");
  const area = `${x(0)},100 ${line} ${x(points.length - 1)},100`;
  const shown = active === null ? null : points[active];

  return (
    <div className="flex flex-col gap-fib-2">
      <div className="grid grid-cols-[3.25rem_minmax(0,1fr)] gap-x-fib-1">
        {/* Sumbu nilai: angka bulat ringkas, garis bantu tipis. */}
        <div className="relative" style={{ height: HEIGHT }} aria-hidden>
          {ticks.map((tick) => (
            <span
              key={tick}
              className="absolute right-0 -translate-y-1/2 text-xs text-muted-foreground"
              style={{ top: `${y(tick)}%` }}
            >
              {tick === 0 ? "0" : formatCompactRupiah(tick)}
            </span>
          ))}
        </div>
        <div className="relative" style={{ height: HEIGHT }} onMouseLeave={() => setActive(null)}>
          <svg
            className="absolute inset-0 size-full overflow-visible"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden
          >
            {ticks.map((tick) => (
              <line
                key={tick}
                x1="0"
                x2="100"
                y1={y(tick)}
                y2={y(tick)}
                stroke="var(--border)"
                strokeWidth="1"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            <polygon points={area} fill={SERIES} fillOpacity="0.1" />
            <polyline
              points={line}
              fill="none"
              stroke={SERIES}
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
            {shown ? (
              <line
                x1={x(active!)}
                x2={x(active!)}
                y1="0"
                y2="100"
                stroke="var(--muted-foreground)"
                strokeWidth="1"
                strokeOpacity="0.4"
                vectorEffect="non-scaling-stroke"
              />
            ) : null}
          </svg>
          {/* Titik hari terakhir selalu tampil; titik hari yang disorot ikut tampil. */}
          {points.map((point, index) =>
            index === points.length - 1 || index === active ? (
              <span
                key={point.date}
                className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-card"
                style={{ left: `${x(index)}%`, top: `${y(point.total)}%`, background: SERIES }}
                aria-hidden
              />
            ) : null,
          )}
          {/* Area sorot per hari, lebih lebar dari titiknya; bisa juga dipilih dengan papan ketik. */}
          <div className="absolute inset-0 flex">
            {points.map((point, index) => (
              <button
                key={point.date}
                type="button"
                className="h-full flex-1 cursor-crosshair outline-none focus-visible:bg-primary/5"
                aria-label={`${point.longLabel}: ${formatRupiah(point.total)}`}
                onMouseEnter={() => setActive(index)}
                onFocus={() => setActive(index)}
                onBlur={() => setActive(null)}
              />
            ))}
          </div>
          {shown ? (
            <div
              role="status"
              className={cn(
                "pointer-events-none absolute top-0 z-10 w-52 rounded-lg border bg-popover p-fib-2 text-sm shadow-lg",
                active! > points.length / 2 ? "-translate-x-[calc(100%+0.75rem)]" : "translate-x-3",
              )}
              style={{ left: `${x(active!)}%` }}
            >
              <p className="text-xs text-muted-foreground">{shown.longLabel}</p>
              <p className="text-base font-semibold">{formatRupiah(shown.total)}</p>
              <ul className="mt-1 flex flex-col gap-0.5">
                {shown.outlets.map((outlet) => (
                  <li key={outlet.name} className="flex justify-between gap-fib-2 text-xs">
                    <span className="text-muted-foreground">{outlet.name}</span>
                    <span className="font-medium">
                      {outlet.amount === null ? "Belum dikirim" : formatRupiah(outlet.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
        {/* Sumbu tanggal. */}
        <div />
        <div className="relative mt-fib-1 h-5" aria-hidden>
          {points.map((point, index) => (
            <span
              key={point.date}
              className={cn(
                "absolute -translate-x-1/2 text-xs whitespace-nowrap",
                index === active ? "font-medium text-foreground" : "text-muted-foreground",
              )}
              style={{ left: `${x(index)}%` }}
            >
              {point.label}
            </span>
          ))}
        </div>
      </div>
      {/* Tampilan tabel untuk pembaca layar. */}
      <table className="sr-only">
        <caption>Pemasukan harian semua outlet</caption>
        <thead>
          <tr>
            <th scope="col">Tanggal</th>
            <th scope="col">Total</th>
          </tr>
        </thead>
        <tbody>
          {points.map((point) => (
            <tr key={point.date}>
              <th scope="row">{point.longLabel}</th>
              <td>{formatRupiah(point.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
