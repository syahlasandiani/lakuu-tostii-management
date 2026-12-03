import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { cardClass } from "@/components/shared/section-card";
import { cn } from "@/lib/utils";

// Kartu satu angka (label, angka, keterangan). Bila punya tautan, seluruh kartu bisa diklik.
// "hero": angka utama halaman, paling besar; "compact": angka pendukung di sebelahnya.
// grouped: beberapa angka pendukung berbagi satu kartu bersekat (lihat StatGroup), jadi tile sendiri
// tidak berbingkai.
export function StatTile({
  label,
  value,
  note,
  tone,
  href,
  size = "compact",
  grouped,
  className,
}: {
  label: string;
  value: string;
  note?: string;
  // "warning": angka yang perlu perhatian; "danger": angka negatif.
  tone?: "warning" | "danger";
  href?: string;
  size?: "hero" | "compact";
  grouped?: boolean;
  className?: string;
}) {
  const hero = size === "hero";
  const body = (
    <>
      <div className="flex items-start justify-between gap-fib-1">
        <p className={cn("text-muted-foreground", hero ? "text-base" : "text-sm")}>{label}</p>
        {href ? (
          <ArrowUpRight
            className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary"
            aria-hidden
          />
        ) : null}
      </div>
      <p
        className={cn(
          "font-semibold",
          hero ? "mt-auto pt-fib-3 text-4xl sm:text-5xl" : "mt-fib-1 text-xl",
          tone === "warning" && "text-amber-800",
          tone === "danger" && "text-destructive",
        )}
      >
        {value}
      </p>
      {note ? (
        <p className={cn("mt-1 text-muted-foreground", hero ? "text-base" : "text-sm")}>{note}</p>
      ) : null}
    </>
  );
  const base = cn(
    !grouped && cardClass,
    "group flex min-w-0 flex-col",
    // Jarak dalam hero sama dengan angka pendukung, supaya label di kartu bersebelahan sejajar.
    hero ? "p-fib-2 sm:px-fib-3 sm:pb-fib-3" : "p-fib-2 sm:px-fib-3",
    className,
  );
  return href ? (
    <Link
      href={href}
      className={cn(
        base,
        "transition-colors duration-150 ease-out",
        grouped ? "hover:bg-surface" : "hover:border-foreground/20",
      )}
    >
      {body}
    </Link>
  ) : (
    <div className={base}>{body}</div>
  );
}

// Angka pendukung dalam satu kartu bersekat: berjajar di tablet, bertumpuk di HP dan laptop.
export function StatGroup({ children }: { children: React.ReactNode }) {
  return (
    <div
      className={cn(
        cardClass,
        "grid divide-y overflow-hidden sm:grid-cols-3 sm:divide-x sm:divide-y-0 lg:grid-cols-1 lg:divide-x-0 lg:divide-y",
      )}
    >
      {children}
    </div>
  );
}
