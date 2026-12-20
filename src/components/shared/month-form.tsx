import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";

import { monthFromParam, todayKey } from "@/server/time";

// Bulan sebelum atau sesudahnya, misalnya ("2026-01", -1) menjadi "2025-12".
function shiftMonth(month: string, delta: number) {
  const [year, monthNumber] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, monthNumber - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

const arrowClass =
  "flex size-11 shrink-0 items-center justify-center text-foreground transition-colors hover:bg-surface outline-none focus-visible:bg-surface focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset";

// Pemilih bulan: panah bulan sebelumnya dan sesudahnya, dengan nama bulan berbahasa Indonesia.
// Berupa tautan biasa, jadi bekerja di semua browser dan langsung berlaku saat ditekan.
// Parameter lain (misalnya outlet) ikut dibawa lewat `hidden`.
export function MonthForm({
  action,
  month,
  hidden,
}: {
  action: string;
  month: string;
  hidden?: Record<string, string>;
}) {
  const current = todayKey().slice(0, 7);
  const href = (target: string) => `${action}?${new URLSearchParams({ ...hidden, month: target })}`;
  const previous = shiftMonth(month, -1);
  const next = shiftMonth(month, 1);

  return (
    <div className="flex items-center gap-fib-2">
      {month === current ? null : (
        <Link href={href(current)} className="text-sm font-medium text-primary hover:underline">
          Bulan ini
        </Link>
      )}
      <nav
        aria-label="Pilih bulan"
        className="inline-flex h-11 items-center overflow-hidden rounded-lg border bg-card"
      >
        <Link
          href={href(previous)}
          aria-label={`Bulan sebelumnya (${monthFromParam(previous).label})`}
          className={arrowClass}
        >
          <ChevronLeft className="size-5" aria-hidden />
        </Link>
        <span className="inline-flex w-72 items-center justify-center gap-fib-1 self-stretch border-x px-fib-3 whitespace-nowrap text-sm font-medium">
          <CalendarDays className="size-4 text-muted-foreground" aria-hidden />
          {monthFromParam(month).label}
        </span>
        {next <= current ? (
          <Link
            href={href(next)}
            aria-label={`Bulan berikutnya (${monthFromParam(next).label})`}
            className={arrowClass}
          >
            <ChevronRight className="size-5" aria-hidden />
          </Link>
        ) : (
          // Bulan yang belum datang tidak bisa dipilih.
          <span className={`${arrowClass} text-muted-foreground/40`} aria-hidden>
            <ChevronRight className="size-5" />
          </span>
        )}
      </nav>
    </div>
  );
}
