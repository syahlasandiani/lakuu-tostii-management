import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { DayPickerButton } from "@/components/shared/day-picker-button";

import { formatDateKey, weekdayOfKey } from "@/lib/format";
import { nextDateKey, previousDateKey, todayKey, type DateKey } from "@/server/time";

const arrowClass =
  "flex size-11 shrink-0 items-center justify-center text-foreground transition-colors hover:bg-surface outline-none focus-visible:bg-surface focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset";

// Pemilih hari: panah hari sebelumnya dan sesudahnya, bentuknya sama dengan pemilih bulan;
// tanggal di tengah membuka kalender untuk lompat jauh.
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
  const today = todayKey();

  return (
    <div className="flex items-center gap-fib-2">
      {date === today ? null : (
        <Link href={href(today)} className="text-sm font-medium text-primary hover:underline">
          Hari ini
        </Link>
      )}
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
        <DayPickerButton
          action={action}
          date={date}
          max={today}
          label={`${weekdayOfKey(date)}, ${formatDateKey(date)}`}
          hidden={hidden}
        />
        {next <= today ? (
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
    </div>
  );
}
