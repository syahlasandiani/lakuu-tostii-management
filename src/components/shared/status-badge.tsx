import { cn } from "@/lib/utils";

// Satu gaya status untuk laporan harian (rekap stok) dan kiriman: hijau = sudah, kuning = belum,
// merah = lewat batas, abu = libur atau belum waktunya. Pil bertitik dengan teks, tidak hanya warna.
export type StatusTone = "done" | "pending" | "late" | "holiday" | "idle";

export const toneStyle: Record<StatusTone, { pill: string; dot: string }> = {
  done: { pill: "bg-emerald-50 text-emerald-700", dot: "bg-emerald-600" },
  pending: { pill: "bg-amber-50 text-amber-800", dot: "bg-amber-500" },
  late: { pill: "bg-red-50 text-red-700", dot: "bg-red-600" },
  holiday: { pill: "bg-zinc-100 text-zinc-700", dot: "bg-zinc-500" },
  idle: { pill: "bg-zinc-100 text-zinc-600", dot: "bg-zinc-400" },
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
  const style = toneStyle[tone];
  return (
    <span
      className={cn(
        "inline-flex h-7 w-fit items-center gap-1.5 rounded-full px-fib-2 text-xs font-medium whitespace-nowrap",
        style.pill,
        className,
      )}
    >
      <span className={cn("size-1.5 shrink-0 rounded-full", style.dot)} aria-hidden />
      {label}
    </span>
  );
}
