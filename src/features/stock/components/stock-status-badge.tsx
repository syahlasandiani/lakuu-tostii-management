import { stockStatusLabel } from "@/features/stock/lib/stock-status";
import type { StockStatus } from "@/features/stock/types";
import { cn } from "@/lib/utils";

export const stockStatusColor: Record<StockStatus, { badge: string; dot: string }> = {
  in_stock: { badge: "bg-emerald-50 text-emerald-700", dot: "bg-emerald-600" },
  low_stock: { badge: "bg-amber-50 text-amber-700", dot: "bg-amber-500" },
  out_of_stock: { badge: "bg-red-50 text-red-700", dot: "bg-red-600" },
};

export function StockStatusBadge({ status }: { status: StockStatus }) {
  const color = stockStatusColor[status];
  return (
    <span
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-full px-fib-2 text-xs font-medium whitespace-nowrap",
        color.badge,
      )}
    >
      <span className={cn("size-1.5 rounded-full", color.dot)} aria-hidden />
      {stockStatusLabel[status]}
    </span>
  );
}
