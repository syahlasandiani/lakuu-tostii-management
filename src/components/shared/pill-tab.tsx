import { cn } from "@/lib/utils";

// Gaya tombol pilihan (gudang, filter, tab): putih berbingkai, yang aktif berwarna utama.
export function pillTabClass(active: boolean, className?: string) {
  return cn(
    "inline-flex h-11 items-center justify-center gap-fib-1 rounded-lg border px-fib-2 text-sm font-medium whitespace-nowrap shadow-xs transition-[color,background-color,border-color,transform] active:scale-[0.98]",
    active
      ? "border-primary bg-primary text-primary-foreground"
      : "bg-card text-foreground hover:bg-surface",
    className,
  );
}
