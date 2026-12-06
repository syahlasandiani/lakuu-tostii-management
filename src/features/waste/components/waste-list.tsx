import { Trash2 } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { CancelWasteButton } from "@/features/waste/components/cancel-waste-button";
import { formatDateKey, formatQuantity, formatRupiah, formatUnit } from "@/lib/format";
import { cn } from "@/lib/utils";
import { wasteReasonLabel } from "@/lib/waste";
import type { WasteRow } from "@/server/services/waste-queries";

// Daftar catatan waste, terbaru dulu. Catatan yang dibatalkan tetap tampil (dicoret, beserta
// alasannya). showLocation untuk Super Admin yang melihat semua lokasi; nilai rupiah hanya ada
// untuk Super Admin. canCancel menentukan catatan mana yang masih boleh dibatalkan pengguna ini.
export function WasteList({
  title,
  rows,
  showLocation = false,
  canCancel,
}: {
  title: string;
  rows: WasteRow[];
  showLocation?: boolean;
  canCancel: (row: WasteRow) => boolean;
}) {
  return (
    <SectionCard title={title}>
      {rows.length === 0 ? (
        <EmptyState plain icon={Trash2} title="Belum ada barang terbuang" />
      ) : (
        <ul className="flex flex-col">
          {rows.map((row) => {
            const cancelled = row.cancellation !== null;
            return (
              <li
                key={row.id}
                className="flex flex-col gap-fib-1 border-b py-fib-2 last:border-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-fib-1">
                    <span className={cn("font-medium", cancelled && "line-through opacity-60")}>
                      {row.itemName} · {formatQuantity(Number(row.quantity), formatUnit(row.unit))}
                    </span>
                    <StatusBadge
                      tone={cancelled ? "idle" : "late"}
                      label={cancelled ? "Dibatalkan" : wasteReasonLabel[row.reason]}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {[
                      formatDateKey(row.date),
                      showLocation ? row.warehouseName : null,
                      `dicatat ${row.createdBy}`,
                      row.note,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {row.cancellation ? (
                    <p className="text-xs text-muted-foreground">
                      Dibatalkan{row.cancellation.by ? ` oleh ${row.cancellation.by}` : ""}:{" "}
                      {row.cancellation.reason}
                    </p>
                  ) : null}
                </div>
                <div className="flex shrink-0 items-center gap-fib-2 sm:justify-end">
                  {row.value !== null ? (
                    <span className={cn("text-sm", cancelled && "line-through opacity-60")}>
                      {formatRupiah(Number(row.value))}
                    </span>
                  ) : null}
                  {!cancelled && canCancel(row) ? (
                    <CancelWasteButton wasteId={row.id} label={`${row.itemName}`} />
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </SectionCard>
  );
}
