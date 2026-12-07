import { CalendarDays } from "lucide-react";

import { formatLongDate } from "@/lib/format";

// Tanggal di samping judul: hari ini di Dashboard, tanggal rekap di Rekap Stok outlet.
export function TodayPill({ date }: { date: Date }) {
  return (
    <span className="inline-flex h-11 w-fit items-center gap-fib-1 rounded-lg border bg-card px-fib-2 text-sm font-medium">
      <CalendarDays className="size-4 text-primary" aria-hidden />
      {formatLongDate(date)}
    </span>
  );
}
