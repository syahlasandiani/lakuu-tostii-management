import { PackageCheck } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { SummaryStrip } from "@/components/shared/summary-strip";
import { bodyCell, headCell, headRow, numberCell } from "@/components/shared/table-styles";
import { DEAD_STOCK_MONTHS, SLOW_MOVING_DAYS, type IdleLevel } from "@/lib/idle-stock";
import { formatDateKey, formatQuantity, formatRupiah, formatUnit } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { IdleStockRow } from "@/server/services/idle-stock";

const levelLabel: Record<IdleLevel, string> = { dead: "Mati", slow: "Lambat" };

function LevelBadge({ level }: { level: IdleLevel }) {
  return <StatusBadge tone={level === "dead" ? "late" : "pending"} label={levelLabel[level]} />;
}

function lastOutLabel(row: IdleStockRow) {
  return row.lastOut ? formatDateKey(row.lastOut) : "Belum pernah keluar";
}

const valueLabel = (value: string | null) => (value === null ? "—" : formatRupiah(Number(value)));

// Tahap 3 #13: barang yang stoknya ada tetapi lama tidak keluar (dipakai atau dikirim).
export function IdleStock({ rows, location }: { rows: IdleStockRow[]; location: string }) {
  const sum = (level: IdleLevel) => {
    const picked = rows.filter((row) => row.level === level);
    return {
      count: picked.length,
      value: picked.reduce((total, row) => total + Number(row.value ?? 0), 0),
      unpriced: picked.filter((row) => row.value === null).length,
    };
  };
  // Barang tanpa harga sama sekali tidak ikut dijumlahkan; disebutkan supaya Rp0 tidak menyesatkan.
  const countNote = ({ count, unpriced }: { count: number; unpriced: number }) =>
    unpriced > 0 ? `${count} barang, ${unpriced} belum berharga` : `${count} barang`;
  const dead = sum("dead");
  const slow = sum("slow");

  return (
    <>
      <SummaryStrip
        label={`Barang tidak bergerak di ${location}`}
        items={[
          {
            label: `Mati: lebih dari ${DEAD_STOCK_MONTHS} bulan tidak keluar`,
            value: formatRupiah(dead.value),
            note: countNote(dead),
            tone: dead.count > 0 ? "warning" : undefined,
          },
          {
            label: `Lambat: ${SLOW_MOVING_DAYS + 1} hari–${DEAD_STOCK_MONTHS} bulan tidak keluar`,
            value: formatRupiah(slow.value),
            note: countNote(slow),
          },
        ]}
      />

      <SectionCard title="Tidak bergerak">
        {rows.length === 0 ? (
          <EmptyState
            plain
            icon={PackageCheck}
            title={`Semua barang di ${location} masih bergerak`}
          />
        ) : (
          <>
            <table className="hidden w-full table-fixed border-collapse lg:table">
              <colgroup>
                {[28, 14, 20, 12, 12, 14].map((width, index) => (
                  <col key={index} style={{ width: `${width}%` }} />
                ))}
              </colgroup>
              <thead>
                <tr className={headRow}>
                  <th scope="col" className={headCell}>
                    Barang
                  </th>
                  <th scope="col" className={cn(headCell, numberCell)}>
                    Stok
                  </th>
                  <th scope="col" className={headCell}>
                    Terakhir keluar
                  </th>
                  <th scope="col" className={cn(headCell, numberCell)}>
                    Lama diam
                  </th>
                  <th scope="col" className={headCell}>
                    Status
                  </th>
                  <th scope="col" className={cn(headCell, numberCell)}>
                    Nilai
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.itemId} className="border-b last:border-0">
                    <th scope="row" className={cn(bodyCell, "text-left font-normal")}>
                      <span className="block truncate font-medium">{row.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {row.code} · {row.category}
                      </span>
                    </th>
                    <td className={cn(bodyCell, numberCell)}>
                      {formatQuantity(Number(row.quantity), formatUnit(row.unit))}
                    </td>
                    <td className={bodyCell}>{lastOutLabel(row)}</td>
                    <td className={cn(bodyCell, numberCell)}>{row.days} hari</td>
                    <td className={bodyCell}>
                      <LevelBadge level={row.level} />
                    </td>
                    <td className={cn(bodyCell, numberCell)}>{valueLabel(row.value)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <ul className="flex flex-col lg:hidden">
              {rows.map((row) => (
                <li
                  key={row.itemId}
                  className="flex items-start justify-between gap-fib-2 border-b py-fib-2 first:pt-0 last:border-0"
                >
                  <span className="flex min-w-0 flex-col gap-1 leading-tight">
                    <span className="truncate font-medium">{row.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {formatQuantity(Number(row.quantity), formatUnit(row.unit))} · diam {row.days}{" "}
                      hari
                    </span>
                    <span className="text-xs text-muted-foreground">
                      Terakhir keluar: {lastOutLabel(row)}
                    </span>
                    <LevelBadge level={row.level} />
                  </span>
                  <span className="shrink-0 text-sm font-medium">{valueLabel(row.value)}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </SectionCard>
    </>
  );
}
