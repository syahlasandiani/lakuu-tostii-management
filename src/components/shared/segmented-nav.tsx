import Link from "next/link";
import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

export type SegmentItem = {
  key: string;
  label: string;
  href: string;
  icon?: LucideIcon;
  // Angka kecil di samping label, misalnya jumlah barang stok rendah.
  badge?: number;
  badgeLabel?: string;
};

// Pilihan segmen (spesifikasi 5.5): deretan tombol di dalam satu wadah; yang aktif berwarna utama.
// Berupa tautan, jadi pilihan tersimpan di alamat halaman.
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
    <nav
      aria-label={label}
      className={cn(
        "inline-flex flex-wrap gap-1 rounded-lg border bg-card p-1 shadow-xs",
        className,
      )}
    >
      {items.map((item) => {
        const current = item.key === active;
        return (
          <Link
            key={item.key}
            href={item.href}
            aria-current={current ? "page" : undefined}
            className={cn(
              "inline-flex h-9 items-center gap-fib-1 rounded-md px-fib-2 text-sm font-medium whitespace-nowrap transition-colors",
              current
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-surface hover:text-foreground",
            )}
          >
            {item.icon ? <item.icon className="size-4 shrink-0" aria-hidden /> : null}
            {item.label}
            {item.badge ? (
              <span
                className={cn(
                  "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs tabular-nums",
                  current ? "bg-primary-foreground text-primary" : "bg-amber-100 text-amber-800",
                )}
                aria-label={item.badgeLabel}
              >
                {item.badge}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
