import { cardClass } from "@/components/shared/section-card";
import { stockStatusColor } from "@/features/stock/components/stock-status-badge";
import { stockStatusLabel } from "@/features/stock/lib/stock-status";
import type { StockRow, StockStatus } from "@/features/stock/types";
import { formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";

const statusOrder: StockStatus[] = ["in_stock", "low_stock", "out_of_stock"];

export function StockSummary({ rows, showValue }: { rows: StockRow[]; showValue: boolean }) {
  const totalValue = rows.reduce((sum, row) => sum + (row.value ?? 0), 0);
  const counts = statusOrder.map((status) => ({
    status,
    count: rows.filter((row) => row.status === status).length,
  }));

  return (
    // Satu kartu dibagi dua menurut golden ratio (38,2% : 61,8%).
    <section
      aria-label="Ringkasan stok"
      className={cn(cardClass, "grid", showValue && "md:grid-cols-[38.2fr_61.8fr]")}
    >
      {showValue ? (
        <div className="flex flex-col justify-center gap-1 border-b p-fib-3 md:border-r md:border-b-0">
          <p className="text-sm text-muted-foreground">Nilai stok</p>
          <p className="text-xl font-semibold">{formatRupiah(totalValue)}</p>
        </div>
      ) : null}
      <div className="flex flex-col gap-fib-2 p-fib-3">
        <p className="flex items-baseline gap-fib-1">
          <span className="text-xl font-semibold">{rows.length}</span>
          <span className="text-sm text-muted-foreground">barang</span>
        </p>
        <div className="flex h-2 origin-left animate-grow-x gap-1" aria-hidden>
          {counts.map(({ status, count }) =>
            count > 0 ? (
              <span
                key={status}
                className={cn("rounded-full", stockStatusColor[status].dot)}
                style={{ flexGrow: count }}
              />
            ) : null,
          )}
        </div>
        <ul className="flex flex-wrap gap-x-fib-3 gap-y-1 text-xs">
          {counts.map(({ status, count }) => (
            <li key={status} className="flex items-center gap-1.5">
              <span
                className={cn("h-3 w-1 rounded-full", stockStatusColor[status].dot)}
                aria-hidden
              />
              <span className="text-muted-foreground">{stockStatusLabel[status]}:</span>
              <span className="font-medium">{count}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
