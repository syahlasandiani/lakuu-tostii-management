"use client";

import { useLayoutEffect, useRef } from "react";

import { cn } from "@/lib/utils";

// Bilah kemajuan. Dengan memoryKey, nilai terakhir yang dilihat disimpan di sessionStorage; saat
// halaman dibuka lagi dan nilainya berubah (misalnya satu tugas baru selesai), bilah bergerak dari
// nilai lama ke nilai baru. Tanpa perubahan, bilah langsung tampil diam.
export function ProgressBar({
  done,
  total,
  label,
  memoryKey,
  className,
}: {
  done: number;
  total: number;
  label: string;
  memoryKey?: string;
  className?: string;
}) {
  const fill = useRef<HTMLDivElement>(null);
  const ratio = total > 0 ? done / total : 0;

  useLayoutEffect(() => {
    const element = fill.current;
    if (!memoryKey || !element) return;
    let previous: number | null = null;
    try {
      const stored = sessionStorage.getItem(memoryKey);
      previous = stored === null ? null : Number(stored);
      sessionStorage.setItem(memoryKey, String(ratio));
    } catch {
      return;
    }
    if (previous === null || Number.isNaN(previous) || previous === ratio) return;
    element.style.transition = "none";
    element.style.width = `${previous * 100}%`;
    element.getBoundingClientRect();
    element.style.transition = "";
    element.style.width = `${ratio * 100}%`;
  }, [memoryKey, ratio]);

  return (
    <div
      className={cn("h-2 overflow-hidden rounded-full bg-latte", className)}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
    >
      <div
        ref={fill}
        className="h-full rounded-full bg-primary transition-[width] duration-[400ms] ease-out"
        style={{ width: `${ratio * 100}%` }}
      />
    </div>
  );
}
