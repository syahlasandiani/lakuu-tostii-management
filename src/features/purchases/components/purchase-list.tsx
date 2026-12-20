import Link from "next/link";
import { ChevronRight, Download, Layers, Plus, ReceiptText, Store, Warehouse } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { PagedTable } from "@/components/shared/paged-table";
import { PageToolbar } from "@/components/shared/page-toolbar";
import { SegmentedNav } from "@/components/shared/segmented-nav";
import { SectionCard } from "@/components/shared/section-card";
import { CardCount } from "@/components/shared/card-count";
import { MonthForm } from "@/components/shared/month-form";
import { formatDateKey } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PurchaseListRow } from "@/server/services/purchase-queries";
import {
  headCell,
  headRow,
  bodyCell,
  numberCell,
  itemSummaryText,
  recordColumns,
} from "@/components/shared/table-styles";
import { PageHeader } from "@/components/layout/page-header";

function itemsLabel(row: PurchaseListRow) {
  const more = row.itemCount - 2;
  return more > 0 ? `${row.itemSummary} +${more} lainnya` : row.itemSummary;
}

type PurchaseListProps = {
  rows: PurchaseListRow[];
  month: string;
  monthLabel: string;
  warehouses: { id: number; name: string; central: boolean }[];
  // Gudang tujuan yang dipilih (id sebagai teks), kosong untuk Semua.
  warehouse: string;
};

export function PurchaseList({ rows, month, monthLabel, warehouses, warehouse }: PurchaseListProps) {
  const href = (id: string) =>
    `/super/stock/purchases?${new URLSearchParams({ month, ...(id ? { warehouse: id } : {}) })}`;
  const exportHref = `/api/export?${new URLSearchParams({ type: "purchases", month, ...(warehouse ? { warehouse } : {}) })}`;

  return (
    <>
      <PageHeader title="Pembelian">
        {/* Bulan tanpa pembelian tidak punya rekap untuk diunduh. */}
        {rows.length > 0 ? (
          <a
            href={exportHref}
            aria-label={`Unduh Excel rekap pembelian ${monthLabel}`}
            className="inline-flex h-11 items-center gap-1.5 rounded-lg border bg-card px-fib-2 text-sm font-medium transition-colors hover:bg-surface"
          >
            <Download className="size-4" aria-hidden />
            Unduh Excel
          </a>
        ) : (
          <span
            aria-disabled
            className="inline-flex h-11 cursor-not-allowed items-center gap-1.5 rounded-lg border bg-card px-fib-2 text-sm font-medium opacity-50"
          >
            <Download className="size-4" aria-hidden />
            Unduh Excel
          </span>
        )}
        <Link
          href="/super/stock/purchases/new"
          className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-primary px-fib-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
        >
          <Plus className="size-4" aria-hidden />
          Catat pembelian
        </Link>
      </PageHeader>

      {/* Baris pilihan yang sama dengan halaman lain: gudang tujuan di kiri, bulan di kanan. */}
      <PageToolbar
        start={
          <SegmentedNav
            label="Pilih gudang tujuan"
            active={warehouse || "all"}
            items={[
              { key: "all", label: "Semua", href: href(""), icon: Layers },
              ...warehouses.map((option) => ({
                key: String(option.id),
                label: option.name,
                href: href(String(option.id)),
                icon: option.central ? Warehouse : Store,
              })),
            ]}
          />
        }
        end={
          <MonthForm
            action="/super/stock/purchases"
            month={month}
            hidden={warehouse ? { warehouse } : undefined}
          />
        }
      />

      <SectionCard
        title={`Pembelian ${monthLabel}`}
        action={<CardCount items={[{ value: rows.length, label: "pembelian" }]} />}
      >
        {rows.length === 0 ? (
          <EmptyState plain icon={ReceiptText} title={`Belum ada pembelian ${monthLabel}`} />
        ) : (
          <PagedTable
            className="w-full table-fixed border-collapse"
            noun="pembelian"
            head={
              <>
                <colgroup>
                  {recordColumns.map((width, index) => (
                    <col key={index} style={{ width: `${width}%` }} />
                  ))}
                </colgroup>
                <thead>
                  <tr className={headRow}>
                    <th scope="col" className={headCell}>
                      Tanggal
                    </th>
                    <th scope="col" className={headCell}>
                      Barang
                    </th>
                    <th scope="col" className={headCell}>
                      Tujuan
                    </th>
                    <th scope="col" className={headCell}>
                      Dicatat oleh
                    </th>
                    <th scope="col" className={cn(headCell, numberCell)}>
                      Nota
                    </th>
                    <th scope="col" className={headCell}>
                      <span className="sr-only">Rincian</span>
                    </th>
                  </tr>
                </thead>
              </>
            }
            rows={rows.map((row) => (
              <tr key={row.id} className="relative border-b transition-colors hover:bg-surface/60">
                <td className={cn(bodyCell, "whitespace-nowrap")}>{formatDateKey(row.date)}</td>
                <td className={bodyCell}>
                  <p className={itemSummaryText} title={itemsLabel(row)}>
                    {itemsLabel(row)}
                  </p>
                  {row.stores.length > 0 ? (
                    <p className="truncate text-xs text-muted-foreground">
                      {row.stores.join(", ")}
                    </p>
                  ) : null}
                </td>
                <td className={cn(bodyCell, "truncate")}>{row.warehouses.join(", ")}</td>
                <td className={cn(bodyCell, "truncate")}>{row.createdBy}</td>
                <td className={cn(bodyCell, numberCell)}>{row.receiptCount}</td>
                <td className={cn(bodyCell, "text-right")}>
                  {/* Seluruh baris bisa diklik lewat tautan yang membentang. Labelnya memuat barang,
                      karena satu tanggal bisa berisi beberapa pembelian. */}
                  <Link
                    href={`/super/stock/purchases/${row.id}`}
                    aria-label={`Rincian pembelian ${formatDateKey(row.date)}, ${itemsLabel(row)}`}
                    className="inline-flex items-center gap-0.5 text-sm font-medium text-primary after:absolute after:inset-0"
                  >
                    Rincian
                    <ChevronRight className="size-4" aria-hidden />
                  </Link>
                </td>
              </tr>
            ))}
          />
        )}
      </SectionCard>
    </>
  );
}
