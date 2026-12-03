import Link from "next/link";
import type { LucideIcon } from "lucide-react";

import { SlidingSegments } from "@/components/shared/sliding-segments";
import { cn } from "@/lib/utils";

export type SegmentItem = {
  key: string;
  label: string;
  // Label pendek untuk HP, supaya semua pilihan muat dalam satu baris.
  shortLabel?: string;
  href: string;
  icon?: LucideIcon;
  // Angka kecil di samping label, misalnya jumlah barang stok rendah.
  badge?: number;
  badgeLabel?: string;
};

// Pilihan segmen (spesifikasi 5.5) bergaya segmented control iOS: wadah abu, pilihan aktif berupa
// keping putih yang sedikit terangkat (satu-satunya bayangan di sini, karena kepingnya memang
// "duduk" di atas wadah). Keping bergeser saat pilihan berganti (SlidingSegments).
// Berupa tautan, jadi pilihan tersimpan di alamat halaman. Di HP memenuhi lebar layar dalam satu
// baris (digeser bila tidak muat), pilihan dibagi rata; mulai tablet turun baris bila banyak.
export function SegmentedNav({
  label,
  items,
  active,
  className,
}: {
  label: string;
  items: SegmentItem[];
  active: string;
  className?: string;
}) {
  return (
    <SlidingSegments
      label={label}
      active={active}
      className={cn(
        "flex w-full gap-0.5 overflow-x-auto rounded-[0.625rem] bg-black/[0.06] p-0.5 sm:inline-flex sm:w-auto sm:flex-wrap",
        className,
      )}
    >
      {items.map((item) => {
        const current = item.key === active;
        return (
          <Link
            key={item.key}
            href={item.href}
            data-key={item.key}
            aria-current={current ? "page" : undefined}
            className={cn(
              "relative inline-flex h-10 flex-1 items-center justify-center gap-fib-1 rounded-lg px-fib-2 text-sm whitespace-nowrap transition-[color,background-color,box-shadow] duration-200 ease-out focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none sm:flex-none",
              // Latar keping sendiri hanya sampai keping yang bergeser terpasang.
              current
                ? "bg-card font-semibold text-foreground shadow-[0_3px_8px_rgb(0_0_0/0.12),0_1px_1px_rgb(0_0_0/0.04)] group-data-[indicator=on]/seg:bg-transparent group-data-[indicator=on]/seg:shadow-none"
                : "font-medium text-foreground/70 hover:text-foreground",
            )}
          >
            {item.icon ? <item.icon className="size-4 shrink-0" aria-hidden /> : null}
            {item.shortLabel ? (
              <>
                <span className="sm:hidden">{item.shortLabel}</span>
                <span className="hidden sm:inline">{item.label}</span>
              </>
            ) : (
              item.label
            )}
            {item.badge ? (
              <span
                className={cn(
                  "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs",
                  "bg-amber-100 text-amber-800",
                )}
                aria-label={item.badgeLabel}
              >
                {item.badge}
              </span>
            ) : null}
          </Link>
        );
      })}
    </SlidingSegments>
  );
}
