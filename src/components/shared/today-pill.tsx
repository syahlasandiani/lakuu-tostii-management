import { CalendarDays } from "lucide-react";

import { formatLongDate } from "@/lib/format";

// Tanggal hari ini di samping judul Dashboard (Super Admin dan karyawan).
export function TodayPill({ date }: { date: Date }) {
  return (
    <span className="inline-flex h-11 w-fit items-center gap-fib-1 rounded-lg border bg-card px-fib-2 text-sm font-medium">
      <CalendarDays className="size-4 text-primary" aria-hidden />
      {formatLongDate(date)}
    </span>
  );
}
