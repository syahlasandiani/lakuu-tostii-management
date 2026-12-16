import { Trash2 } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { PagedTable } from "@/components/shared/paged-table";
import { SectionCard } from "@/components/shared/section-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { bodyCell, headCell, headRow, numberCell } from "@/components/shared/table-styles";
import { CancelWasteButton } from "@/features/waste/components/cancel-waste-button";
import { formatDateKey, formatQuantity, formatRupiah, formatUnit } from "@/lib/format";
import { cn } from "@/lib/utils";
import { wasteReasonLabel } from "@/lib/waste";
import type { WasteRow } from "@/server/services/waste-queries";

type Column = { key: string; label: string; width: number; number?: boolean; hidden?: boolean };

// Tabel catatan barang terbuang, terbaru dulu, dibagi per halaman. Kategori ditulis biasa (bukan
// status); satu-satunya label adalah "Dibatalkan", di kolom terakhir tempat tombol Batalkan. Catatan
// yang dibatalkan tetap tampil dicoret, alasannya di baris keterangan bawah nama barang.
// showLocation (lokasi di bawah tanggal) untuk Super Admin yang melihat semua lokasi; showValue (nilai rupiah) hanya untuk
// Super Admin. canCancel menentukan catatan mana yang masih boleh dibatalkan pengguna ini.
export function WasteList({
  title,
  rows,
  showLocation = false,
  showValue = false,
  canCancel,
}: {
  title: string;
  rows: WasteRow[];
  showLocation?: boolean;
  showValue?: boolean;
  canCancel: (row: WasteRow) => boolean;
}) {
  const columns: Column[] = [
    { key: "date", label: showLocation ? "Tanggal, lokasi" : "Tanggal", width: 18 },
    // Barang paling lebar: keterangan pembatalan di bawahnya dibaca utuh.
    { key: "item", label: "Barang", width: 17 },
    { key: "quantity", label: "Jumlah", width: 9, number: true },
    { key: "reason", label: "Kategori", width: 16 },
    { key: "by", label: "Dicatat oleh", width: 15 },
    { key: "value", label: "Nilai", width: 11, number: true },
    { key: "action", label: "Tindakan", width: 14, hidden: true },
  ].filter((column) => column.key !== "value" || showValue);
  // Lebar kolom yang tidak dipakai dibagi ke kolom Barang.
  const spare = 100 - columns.reduce((sum, column) => sum + column.width, 0);

  return (
    <SectionCard title={title}>
      {rows.length === 0 ? (
        <EmptyState plain icon={Trash2} title="Belum ada barang terbuang" />
      ) : (
        <PagedTable
          className="w-full table-fixed border-collapse"
          noun="catatan"
          head={
            <>
              <colgroup>
                {columns.map((column) => (
                  <col
                    key={column.key}
                    style={{ width: `${column.width + (column.key === "item" ? spare : 0)}%` }}
                  />
                ))}
              </colgroup>
              <thead>
                <tr className={headRow}>
                  {columns.map((column) => (
                    <th
                      key={column.key}
                      scope="col"
                      className={cn(headCell, column.number && numberCell)}
                    >
                      {column.hidden ? (
                        <span className="sr-only">{column.label}</span>
                      ) : (
                        column.label
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
            </>
          }
          rows={rows.map((row) => {
            const cancelled = row.cancellation !== null;
            const struck = cancelled && "text-muted-foreground line-through";
            const details = cancelled
              ? `Dibatalkan${row.cancellation!.by ? ` oleh ${row.cancellation!.by}` : ""}: ${row.cancellation!.reason}`
              : row.note;
            return (
              <tr key={row.id} className="border-b">
                <td className={cn(bodyCell, "whitespace-nowrap")}>
                  <p>{formatDateKey(row.date)}</p>
                  {/* Lokasi di bawah tanggal, seperti nomor permintaan di tabel Permintaan. */}
                  {showLocation ? (
                    <p className="truncate text-xs text-muted-foreground">{row.warehouseName}</p>
                  ) : null}
                </td>
                <td className={bodyCell}>
                  <p className={cn("truncate", struck)} title={row.itemName}>
                    {row.itemName}
                  </p>
                  {/* Keterangan (alasan pembatalan atau catatan) dibaca utuh, jadi boleh terlipat. */}
                  {details ? (
                    <p className="text-xs break-words text-muted-foreground">{details}</p>
                  ) : null}
                </td>
                <td className={cn(bodyCell, numberCell, "whitespace-nowrap", struck)}>
                  {formatQuantity(Number(row.quantity), formatUnit(row.unit))}
                </td>
                <td
                  className={cn(
                    bodyCell,
                    "whitespace-nowrap",
                    cancelled && "text-muted-foreground",
                  )}
                >
                  {wasteReasonLabel[row.reason]}
                </td>
                <td className={cn(bodyCell, "break-words")}>{row.createdBy}</td>
                {showValue ? (
                  <td className={cn(bodyCell, numberCell, "whitespace-nowrap", struck)}>
                    {row.value !== null ? formatRupiah(Number(row.value)) : "–"}
                  </td>
                ) : null}
                <td className={cn(bodyCell, "text-right")}>
                  {cancelled ? (
                    <StatusBadge tone="idle" label="Dibatalkan" />
                  ) : canCancel(row) ? (
                    <CancelWasteButton
                      wasteId={row.id}
                      label={`${row.itemName} ${formatQuantity(Number(row.quantity), formatUnit(row.unit))}, ${formatDateKey(row.date)}`}
                    />
                  ) : null}
                </td>
              </tr>
            );
          })}
        />
      )}
    </SectionCard>
  );
}
