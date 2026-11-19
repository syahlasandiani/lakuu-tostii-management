import { Warehouse as WarehouseIcon } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { SummaryStrip } from "@/components/shared/summary-strip";
import { formatDateKey, formatQuantity, formatUnit } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { StockUsageRow } from "@/server/dto/stock";

type UsageProps = {
  warehouseName: string;
  central: boolean;
  periodLabel: string;
  to: string;
  countDays: number;
  holidays: number;
  rows: StockUsageRow[];
};

const headCell =
  "h-[3.4375rem] px-fib-2 text-xs font-medium text-muted-foreground first:rounded-l-lg last:rounded-r-lg";
const bodyCell = "h-[3.4375rem] px-fib-2 text-sm";

function signed(value: number, unit: string) {
  if (value === 0) return "–";
  const text = formatQuantity(Math.abs(value), unit);
  return value > 0 ? `+${text}` : `-${text}`;
}

// Laporan pemakaian per barang dalam satu bulan: jumlah terpakai dari selisih rekap harian,
// rata-rata per hari rekap, dan penyesuaian. Gudang Pusat tidak punya rekap harian, jadi tidak
// punya pemakaian.
export function StockUsage({
  warehouseName,
  central,
  periodLabel,
  to,
  countDays,
  holidays,
  rows,
}: UsageProps) {
  if (central) {
    return (
      <EmptyState
        icon={WarehouseIcon}
        title="Gudang Pusat tidak punya pemakaian"
        description="Pemakaian dihitung dari rekap stok harian di setiap outlet. Pilih Outlet Tostii atau Outlet Lakuu."
      />
    );
  }

  const used = rows.filter((row) => Number(row.usage) > 0).length;
  const review = rows.reduce((sum, row) => sum + row.needsReview, 0);
  // Barang yang terpakai lebih dulu, dari yang paling banyak (dibandingkan per satuan barang).
  const sorted = [...rows].sort(
    (a, b) => Number(b.usage) - Number(a.usage) || a.code.localeCompare(b.code),
  );

  return (
    <>
      <SummaryStrip
        label={`Ringkasan pemakaian ${warehouseName} ${periodLabel}`}
        items={[
          {
            label: "Hari rekap",
            value: `${countDays} hari`,
            note: holidays > 0 ? `${holidays} hari libur` : `sampai ${formatDateKey(to)}`,
          },
          { label: "Barang terpakai", value: `${used} dari ${rows.length}` },
          {
            label: "Perlu ditinjau",
            value: `${review} penyesuaian`,
            note: "Sisa fisik lebih banyak dari catatan",
            tone: review > 0 ? "warning" : undefined,
          },
        ]}
      />
      <SectionCard title={`Pemakaian ${periodLabel}`}>
        <div className="relative -mx-fib-2 overflow-x-auto px-fib-2 sm:mx-0 sm:px-0">
          <table className="w-full min-w-[38rem] border-collapse">
            <thead>
              <tr className="bg-surface">
                <th scope="col" className={cn(headCell, "text-left")}>
                  Barang
                </th>
                <th scope="col" className={cn(headCell, "text-right")}>
                  Pemakaian
                </th>
                <th scope="col" className={cn(headCell, "text-right")}>
                  Rata-rata per hari rekap
                </th>
                <th scope="col" className={cn(headCell, "text-right")}>
                  Penyesuaian
                </th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((row) => {
                const unit = formatUnit(row.unit);
                const usage = Number(row.usage);
                const adjustment = Number(row.adjustment);
                return (
                  <tr key={row.itemId} className="border-b last:border-0">
                    <th scope="row" className={cn(bodyCell, "text-left font-normal")}>
                      <span className="font-medium">{row.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        {row.code} · {row.category}
                      </span>
                    </th>
                    <td className={cn(bodyCell, "text-right", usage > 0 && "font-medium")}>
                      {usage > 0 ? formatQuantity(usage, unit) : "–"}
                    </td>
                    <td className={cn(bodyCell, "text-right text-muted-foreground")}>
                      {usage > 0 && countDays > 0 ? formatQuantity(usage / countDays, unit) : "–"}
                    </td>
                    <td
                      className={cn(
                        bodyCell,
                        "text-right",
                        row.needsReview > 0 && "font-medium text-amber-700",
                      )}
                    >
                      {signed(adjustment, unit)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">
          Pemakaian dihitung dari selisih rekap stok harian dan ikut berubah bila ada pembelian,
          pengiriman, atau koreksi bertanggal mundur. Penyesuaian berwarna oranye belum ditinjau.
        </p>
      </SectionCard>
    </>
  );
}
