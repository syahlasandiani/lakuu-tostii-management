import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";

import { formatDateKey, weekdayOfKey } from "@/lib/format";
import { nextDateKey, previousDateKey, todayKey, type DateKey } from "@/server/time";

const arrowClass =
  "flex size-11 shrink-0 items-center justify-center text-foreground transition-colors hover:bg-surface";

// Pemilih hari: panah hari sebelumnya dan sesudahnya, bentuknya sama dengan pemilih bulan.
// Hari yang belum datang tidak bisa dipilih. Parameter lain ikut dibawa lewat `hidden`.
export function DayNav({
  action,
  date,
  hidden,
}: {
  action: string;
  date: DateKey;
  hidden?: Record<string, string>;
}) {
  const href = (target: string) => `${action}?${new URLSearchParams({ ...hidden, date: target })}`;
  const previous = previousDateKey(date);
  const next = nextDateKey(date);

  return (
    <nav
      aria-label="Pilih tanggal"
      className="inline-flex h-11 items-center overflow-hidden rounded-lg border bg-card"
    >
      <Link
        href={href(previous)}
        aria-label={`Hari sebelumnya (${formatDateKey(previous)})`}
        className={arrowClass}
      >
        <ChevronLeft className="size-5" aria-hidden />
      </Link>
      <span className="inline-flex min-w-56 items-center justify-center gap-fib-1 self-stretch border-x px-fib-3 text-sm font-medium">
        <CalendarDays className="size-4 text-muted-foreground" aria-hidden />
        {weekdayOfKey(date)}, {formatDateKey(date)}
      </span>
      {next <= todayKey() ? (
        <Link
          href={href(next)}
          aria-label={`Hari berikutnya (${formatDateKey(next)})`}
          className={arrowClass}
        >
          <ChevronRight className="size-5" aria-hidden />
        </Link>
      ) : (
        <span className={`${arrowClass} text-muted-foreground/40`} aria-hidden>
          <ChevronRight className="size-5" />
        </span>
      )}
    </nav>
  );
}
