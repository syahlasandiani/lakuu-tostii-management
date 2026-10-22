import { CalendarOff, CircleCheck, CircleDashed, CircleX, TriangleAlert } from "lucide-react";

import { cn } from "@/lib/utils";

// Satu gaya status untuk laporan harian (rekap stok, pemasukan): hijau = sudah, kuning = belum,
// merah = lewat batas, abu = libur atau belum waktunya.
export type StatusTone = "done" | "pending" | "late" | "holiday" | "idle";

const toneStyle: Record<StatusTone, { className: string; icon: typeof CircleCheck }> = {
  done: { className: "bg-emerald-50 text-emerald-700", icon: CircleCheck },
  pending: { className: "bg-amber-50 text-amber-800", icon: TriangleAlert },
  late: { className: "bg-red-50 text-red-700", icon: CircleX },
  holiday: { className: "bg-zinc-100 text-zinc-700", icon: CalendarOff },
  idle: { className: "bg-zinc-100 text-zinc-700", icon: CircleDashed },
};

export function StatusBadge({
  tone,
  label,
  className,
}: {
  tone: StatusTone;
  label: string;
  className?: string;
}) {
  const { className: toneClass, icon: Icon } = toneStyle[tone];
  return (
    <span
      className={cn(
        "inline-flex h-7 w-fit items-center gap-1 rounded-full px-fib-1 text-xs font-medium whitespace-nowrap",
        toneClass,
        className,
      )}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden />
      {label}
    </span>
  );
}
