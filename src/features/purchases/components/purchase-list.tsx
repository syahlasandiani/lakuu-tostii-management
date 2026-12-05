import Link from "next/link";
import { Download, Plus, ReceiptText, ChevronRight } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { PageToolbar } from "@/components/shared/page-toolbar";
import { SectionCard } from "@/components/shared/section-card";
import { SummaryStrip } from "@/components/shared/summary-strip";
import { MonthForm } from "@/components/shared/month-form";
import { formatDateKey, formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PurchaseListRow } from "@/server/services/purchase-queries";
import { headCell, headRow, bodyCell, numberCell } from "@/components/shared/table-styles";
import { PageHeader } from "@/components/layout/page-header";

function itemsLabel(row: PurchaseListRow) {
  const more = row.itemCount - 2;
  return more > 0 ? `${row.itemSummary} +${more} lainnya` : row.itemSummary;
}

type PurchaseListProps = {
  rows: PurchaseListRow[];
  month: string;
  monthLabel: string;
};

export function PurchaseList({ rows, month, monthLabel }: PurchaseListProps) {
  const total = rows.reduce((sum, row) => sum + Number(row.totalAmount), 0);
  const itemLines = rows.reduce((sum, row) => sum + row.itemCount, 0);

  return (
    <>
      <PageHeader title="Pembelian">
        <a
          href={`/api/export?type=purchases&month=${month}`}
          aria-label={`Unduh Excel rekap pembelian ${monthLabel}`}
          className="inline-flex h-11 items-center gap-1.5 rounded-lg border bg-card px-fib-2 text-sm font-medium transition-colors hover:bg-surface"
        >
          <Download className="size-4" aria-hidden />
          Unduh Excel
        </a>
        <Link
          href="/super/stock/purchases/new"
          className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-primary px-fib-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
        >
          <Plus className="size-4" aria-hidden />
          Catat pembelian
        </Link>
      </PageHeader>

      {/* Baris pilihan yang sama dengan halaman lain: bulan di kanan. */}
      <PageToolbar end={<MonthForm action="/super/stock/purchases" month={month} />} />

      <SummaryStrip
        label="Ringkasan pembelian"
        items={[
          { label: `Total nota ${monthLabel}`, value: formatRupiah(total) },
          {
            label: "Jumlah pembelian",
            value: String(rows.length),
            note: `${itemLines} baris barang`,
          },
        ]}
      />

      <SectionCard>
        {rows.length === 0 ? (
          <EmptyState plain icon={ReceiptText} title={`Belum ada pembelian ${monthLabel}`} />
        ) : (
          <>
            <table className="hidden w-full table-fixed border-collapse lg:table">
              <colgroup>
                {[16, 28, 18, 14, 14, 10].map((width, index) => (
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
                    Gudang tujuan
                  </th>
                  <th scope="col" className={headCell}>
                    Dicatat oleh
                  </th>
                  <th scope="col" className={cn(headCell, numberCell)}>
                    Total nota
                  </th>
                  <th scope="col" className={headCell}>
                    <span className="sr-only">Rincian</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.id}
                    className="relative border-b transition-colors hover:bg-surface/60"
                  >
                    <td className={cn(bodyCell, "whitespace-nowrap")}>{formatDateKey(row.date)}</td>
                    <td className={bodyCell}>
                      <p className="truncate">{itemsLabel(row)}</p>
                      {row.stores.length > 0 ? (
                        <p className="truncate text-xs text-muted-foreground">
                          {row.stores.join(", ")}
                        </p>
                      ) : null}
                    </td>
                    <td className={cn(bodyCell, "truncate")}>{row.warehouses.join(", ")}</td>
                    <td className={cn(bodyCell, "truncate")}>{row.createdBy}</td>
                    <td className={cn(bodyCell, numberCell)}>
                      {formatRupiah(Number(row.totalAmount))}
                      <span className="block text-xs text-muted-foreground">
                        {row.receiptCount} nota
                      </span>
                    </td>
                    <td className={cn(bodyCell, "text-right")}>
                      {/* Seluruh baris bisa diklik lewat tautan yang membentang. */}
                      <Link
                        href={`/super/stock/purchases/${row.id}`}
                        aria-label={`Rincian pembelian ${formatDateKey(row.date)}`}
                        className="inline-flex items-center gap-0.5 text-sm font-medium text-primary after:absolute after:inset-0"
                      >
                        Rincian
                        <ChevronRight className="size-4" aria-hidden />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <ul className="flex flex-col lg:hidden">
              {rows.map((row) => (
                <li key={row.id} className="border-b first:pt-0">
                  <Link
                    href={`/super/stock/purchases/${row.id}`}
                    className="flex items-start justify-between gap-fib-2 py-fib-2"
                  >
                    <span className="flex min-w-0 flex-col gap-0.5 leading-tight">
                      <span className="truncate font-medium">{itemsLabel(row)}</span>
                      <span className="text-xs text-muted-foreground">
                        {formatDateKey(row.date)} · {row.warehouses.join(", ")}
                      </span>
                      {row.stores.length > 0 ? (
                        <span className="truncate text-xs text-muted-foreground">
                          {row.stores.join(", ")}
                        </span>
                      ) : null}
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-0.5">
                      <span className="font-medium">{formatRupiah(Number(row.totalAmount))}</span>
                      <span className="text-xs text-muted-foreground">{row.receiptCount} nota</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </SectionCard>
    </>
  );
}
