import { CalendarOff, CircleCheck, CircleDashed } from "lucide-react";

import { cn } from "@/lib/utils";

// Satu gaya status untuk semua isian harian (Cek Stok, pemasukan, absensi), di semua halaman:
// hijau = sudah, abu = libur, kuning = belum.
export type DailyStatus = "done" | "holiday" | "open";

const style: Record<DailyStatus, { className: string; icon: typeof CircleCheck }> = {
  done: { className: "bg-emerald-50 text-emerald-700", icon: CircleCheck },
  holiday: { className: "bg-zinc-100 text-zinc-700", icon: CalendarOff },
  open: { className: "bg-amber-50 text-amber-800", icon: CircleDashed },
};

export function StatusBadge({
  status,
  label,
  className,
}: {
  status: DailyStatus;
  label: string;
  className?: string;
}) {
  const { className: tone, icon: Icon } = style[status];
  return (
    <span
      className={cn(
        "inline-flex h-7 w-fit items-center gap-1 rounded-full px-fib-1 text-xs font-medium whitespace-nowrap",
        tone,
        className,
      )}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden />
      {label}
    </span>
  );
}
