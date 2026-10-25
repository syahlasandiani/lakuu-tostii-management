import { cardClass } from "@/components/shared/section-card";
import { stockStatusColor } from "@/features/stock/components/stock-status-badge";
import { stockStatusLabel } from "@/features/stock/lib/stock-status";
import type { StockRow, StockStatus } from "@/features/stock/types";
import { formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";

const statusOrder: StockStatus[] = ["in_stock", "low_stock", "out_of_stock"];

// Ringkasan satu lokasi (spesifikasi 5.3) dalam satu kartu: nilai stok di kiri, jumlah barang
// beserta sebaran statusnya (batang bersegmen dan keterangan) di kanan.
export function StockSummary({
  rows,
  showValue,
  opened,
}: {
  rows: StockRow[];
  showValue: boolean;
  // Gudang sudah punya stok awal. Sebelum itu status stok belum bermakna.
  opened: boolean;
}) {
  const totalValue = rows.reduce((sum, row) => sum + (row.value ?? 0), 0);
  const unpriced = rows.filter((row) => row.value === null).length;
  const counts = statusOrder.map((status) => ({
    status,
    count: rows.filter((row) => row.status === status).length,
  }));

  return (
    <section
      aria-label="Ringkasan stok"
      className={cn(
        cardClass,
        "grid divide-y lg:divide-x lg:divide-y-0",
        showValue && "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.618fr)]",
      )}
    >
      {showValue ? (
        <div className="flex min-w-0 flex-col gap-1 p-fib-3">
          <p className="text-sm text-muted-foreground">Nilai stok</p>
          <p className="text-2xl font-semibold">{formatRupiah(totalValue)}</p>
          {unpriced > 0 ? (
            <p className="text-xs text-muted-foreground">{unpriced} barang belum punya harga</p>
          ) : null}
        </div>
      ) : null}

      <div className="flex min-w-0 flex-col gap-fib-2 p-fib-3">
        <div className="flex items-baseline justify-between gap-fib-2">
          <p className="text-sm text-muted-foreground">Barang terdaftar</p>
          <p className="text-xl font-semibold">{rows.length} barang</p>
        </div>
        {opened && rows.length > 0 ? (
          <>
            {/* Batang bersegmen: lebar tiap bagian sebanding dengan jumlah barang berstatus itu. */}
            <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full" aria-hidden>
              {counts.map(({ status, count }) =>
                count > 0 ? (
                  <span
                    key={status}
                    className={cn("h-full", stockStatusColor[status].dot)}
                    style={{ flexGrow: count }}
                  />
                ) : null,
              )}
            </div>
            <ul className="flex flex-wrap gap-x-fib-3 gap-y-fib-1 text-sm">
              {counts.map(({ status, count }) => (
                <li key={status} className="flex items-center gap-1.5">
                  <span
                    className={cn("size-2 shrink-0 rounded-full", stockStatusColor[status].dot)}
                    aria-hidden
                  />
                  <span className="text-muted-foreground">{stockStatusLabel[status]}</span>
                  <span className="font-medium">{count}</span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <div className="h-2.5 rounded-full bg-surface" aria-hidden />
            <p className="text-xs text-muted-foreground">
              {opened
                ? "Belum ada barang di lokasi ini."
                : "Status stok tampil setelah stok awal diisi."}
            </p>
          </>
        )}
      </div>
    </section>
  );
}
