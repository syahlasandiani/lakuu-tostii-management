import Link from "next/link";
import { Plus, Store, Truck, ChevronRight } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { PageToolbar } from "@/components/shared/page-toolbar";
import { SegmentedNav } from "@/components/shared/segmented-nav";
import { SectionCard } from "@/components/shared/section-card";
import { SummaryStrip, type SummaryItem } from "@/components/shared/summary-strip";
import { headCell, headRow, bodyCell } from "@/components/shared/table-styles";
import { MonthForm } from "@/components/shared/month-form";
import { ShipmentStatusBadge } from "@/features/shipments/components/shipment-status";
import { formatDateKey, formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";
import type {
  DeliveryTimeRow,
  DurationAverage,
  ShipmentListRow,
} from "@/server/services/shipment-queries";
import { PageHeader } from "@/components/layout/page-header";

function itemsLabel(row: ShipmentListRow) {
  const more = row.itemCount - 2;
  return more > 0 ? `${row.itemSummary} +${more} lainnya` : row.itemSummary;
}

// Rata-rata waktu pengiriman per outlet, dua angka per outlet.
function deliveryItems(rows: DeliveryTimeRow[]): SummaryItem[] {
  const item = (label: string, average: DurationAverage | null, empty: string): SummaryItem =>
    average
      ? {
          label,
          value: formatDuration(average.minutes),
          note: `Rata-rata ${average.count} kiriman`,
        }
      : { label, value: "—", note: empty };
  return rows.flatMap((row) => [
    item(`${row.outletName}: dikirim → diterima`, row.shipped, "Belum ada kiriman diterima"),
    item(
      `${row.outletName}: diminta → diterima`,
      row.requested,
      "Belum ada kiriman dari permintaan",
    ),
  ]);
}

type ShipmentListProps = {
  rows: ShipmentListRow[];
  deliveryTimes: DeliveryTimeRow[];
  month: string;
  monthLabel: string;
  outlets: { id: number; name: string }[];
  outlet: string;
};

export function ShipmentList({
  rows,
  deliveryTimes,
  month,
  monthLabel,
  outlets,
  outlet,
}: ShipmentListProps) {
  return (
    <>
      <PageHeader title="Pengiriman">
        <Link
          href="/super/stock/shipments/new"
          className="inline-flex h-11 items-center gap-1.5 self-start rounded-lg bg-primary px-fib-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
        >
          <Plus className="size-4" aria-hidden />
          Kirim barang
        </Link>
      </PageHeader>

      {/* Baris pilihan yang sama dengan halaman lain: outlet tujuan di kiri, bulan di kanan. */}
      <PageToolbar
        start={
          <SegmentedNav
            label="Pilih outlet tujuan"
            active={outlet || "all"}
            items={[
              {
                key: "all",
                label: "Semua",
                href: `/super/stock/shipments?${new URLSearchParams({ month })}`,
              },
              ...outlets.map((option) => ({
                key: String(option.id),
                label: option.name,
                href: `/super/stock/shipments?${new URLSearchParams({ month, outlet: String(option.id) })}`,
                icon: Store,
              })),
            ]}
          />
        }
        end={
          <MonthForm
            action="/super/stock/shipments"
            month={month}
            hidden={outlet ? { outlet } : undefined}
          />
        }
      />

      {deliveryTimes.length > 0 ? (
        <SummaryStrip
          label={`Rata-rata waktu pengiriman ${monthLabel}`}
          items={deliveryItems(deliveryTimes)}
        />
      ) : null}

      <SectionCard>
        {rows.length === 0 ? (
          <EmptyState plain icon={Truck} title={`Belum ada pengiriman ${monthLabel}`} />
        ) : (
          <>
            <table className="hidden w-full table-fixed border-collapse lg:table">
              <colgroup>
                {[16, 23, 14, 12, 25, 10].map((width, index) => (
                  <col key={index} style={{ width: `${width}%` }} />
                ))}
              </colgroup>
              <thead>
                <tr className={headRow}>
                  <th scope="col" className={headCell}>
                    Tanggal kirim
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
                  <th scope="col" className={headCell}>
                    Status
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
                    <td className={cn(bodyCell, "whitespace-nowrap")}>
                      <p>{formatDateKey(row.date)}</p>
                      <p className="text-xs text-muted-foreground">{row.number}</p>
                    </td>
                    <td className={cn(bodyCell, "truncate")}>{itemsLabel(row)}</td>
                    <td className={bodyCell}>
                      <p>{row.destination}</p>
                      {row.purchaseId ? (
                        <p className="text-xs text-muted-foreground">Dari pembelian</p>
                      ) : null}
                    </td>
                    <td className={bodyCell}>{row.createdBy}</td>
                    <td className={bodyCell}>
                      <ShipmentStatusBadge status={row.status} />
                    </td>
                    <td className={cn(bodyCell, "text-right")}>
                      {/* Seluruh baris bisa diklik lewat tautan yang membentang. */}
                      <Link
                        href={`/super/stock/shipments/${row.id}`}
                        aria-label={`Rincian pengiriman ${formatDateKey(row.date)} ke ${row.destination}`}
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
                    href={`/super/stock/shipments/${row.id}`}
                    className="flex items-start justify-between gap-fib-2 py-fib-2"
                  >
                    <span className="flex min-w-0 flex-col gap-1 leading-tight">
                      <span className="truncate font-medium">{itemsLabel(row)}</span>
                      <span className="text-xs text-muted-foreground">
                        {row.number} · {formatDateKey(row.date)} · ke {row.destination}
                        {row.purchaseId ? " · dari pembelian" : ""}
                      </span>
                      <ShipmentStatusBadge status={row.status} />
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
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
