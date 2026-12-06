import { cn } from "@/lib/utils";

// Satu gaya status untuk laporan harian (rekap stok) dan kiriman: hijau = sudah, kuning = belum,
// merah = lewat batas, abu = libur atau belum waktunya. Pil bertitik dengan teks, tidak hanya warna.
export type StatusTone = "done" | "pending" | "late" | "holiday" | "idle";

export const toneStyle: Record<StatusTone, { pill: string; dot: string }> = {
  done: { pill: "bg-success-soft text-success", dot: "bg-success" },
  pending: { pill: "bg-warning-soft text-warning", dot: "bg-warning-strong" },
  late: { pill: "bg-destructive-soft text-destructive", dot: "bg-destructive" },
  holiday: { pill: "bg-surface text-foreground/80", dot: "bg-muted-foreground" },
  idle: { pill: "bg-surface text-muted-foreground", dot: "bg-muted-foreground/50" },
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
