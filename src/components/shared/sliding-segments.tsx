"use client";

import { useRef, useState } from "react";

import { useSlidingIndicator } from "@/components/shared/use-sliding-indicator";
import { cn } from "@/lib/utils";

// Wadah segmented control dengan keping putih yang bergeser ke pilihan aktif. Pilihannya tautan
// yang dibuat di server (boleh berisi ikon), masing-masing bertanda data-key. Keping langsung
// bergeser saat pilihan ditekan, tanpa menunggu halaman berikutnya selesai dimuat.
export function SlidingSegments({
  label,
  active,
  className,
  children,
}: {
  label: string;
  active: string;
  className?: string;
  children: React.ReactNode;
}) {
  const nav = useRef<HTMLElement>(null);
  const thumb = useRef<HTMLSpanElement>(null);
  // Pilihan yang baru ditekan, berlaku sampai alamat halaman ikut berganti.
  const [pending, setPending] = useState<{ key: string; from: string } | null>(null);
  const current = pending && pending.from === active ? pending.key : active;
  useSlidingIndicator(
    nav,
    thumb,
    `[data-key="${current.replaceAll('"', '\\"')}"]`,
    current,
    `segments:${label}`,
  );

  return (
    <nav
      ref={nav}
      aria-label={label}
      className={cn("group/seg relative", className)}
      onClick={(event) => {
        const key = (event.target as HTMLElement).closest<HTMLElement>("[data-key]")?.dataset.key;
        if (key && key !== active) setPending({ key, from: active });
      }}
    >
      <span
        ref={thumb}
        aria-hidden
        className="pointer-events-none absolute top-0 left-0 rounded-lg bg-card opacity-0 shadow-[0_3px_8px_rgb(0_0_0/0.12),0_1px_1px_rgb(0_0_0/0.04)] transition-[transform,width,height] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none"
      />
      {children}
    </nav>
  );
}
