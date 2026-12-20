import Link from "next/link";
import { ChevronRight, Layers, Plus, Store, Truck } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { PageToolbar } from "@/components/shared/page-toolbar";
import { PagedTable } from "@/components/shared/paged-table";
import { SegmentedNav } from "@/components/shared/segmented-nav";
import { SectionCard } from "@/components/shared/section-card";
import { CardCount } from "@/components/shared/card-count";
import {
  headCell,
  headRow,
  bodyCell,
  statusCell,
  itemSummaryText,
  recordColumns,
} from "@/components/shared/table-styles";
import { MonthForm } from "@/components/shared/month-form";
import { ShipmentStatusBadge } from "@/features/shipments/components/shipment-status";
import { formatDateKey } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ShipmentListRow } from "@/server/services/shipment-queries";
import { PageHeader } from "@/components/layout/page-header";
import { SectionTabs } from "@/components/shared/section-tabs";

function itemsLabel(row: ShipmentListRow) {
  const more = row.itemCount - 2;
  return more > 0 ? `${row.itemSummary} +${more} lainnya` : row.itemSummary;
}

type ShipmentListProps = {
  rows: ShipmentListRow[];
  month: string;
  monthLabel: string;
  outlets: { id: number; name: string }[];
  outlet: string;
};

export function ShipmentList({ rows, month, monthLabel, outlets, outlet }: ShipmentListProps) {
  return (
    <>
      <PageHeader title="Pengiriman">
        <Link
          href="/super/stock/shipments/new"
          className="inline-flex h-11 items-center gap-1.5 self-start rounded-lg bg-primary px-fib-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
        >
          <Plus className="size-4" aria-hidden />
          Siapkan kiriman
        </Link>
      </PageHeader>
      <SectionTabs section="shipping" />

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
                icon: Layers,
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

      <SectionCard
        title={`Kiriman ${monthLabel}`}
        action={<CardCount items={[{ value: rows.length, label: "kiriman" }]} />}
      >
        {rows.length === 0 ? (
          <EmptyState plain icon={Truck} title={`Belum ada pengiriman ${monthLabel}`} />
        ) : (
          <PagedTable
            className="w-full table-fixed border-collapse"
            noun="kiriman"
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
                    <th scope="col" className={cn(headCell, statusCell)}>
                      Status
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
                <td className={cn(bodyCell, "whitespace-nowrap")}>
                  <p>{formatDateKey(row.date)}</p>
                  <p className="text-xs text-muted-foreground">{row.number}</p>
                </td>
                <td className={bodyCell}>
                  <span className={itemSummaryText} title={itemsLabel(row)}>
                    {itemsLabel(row)}
                  </span>
                </td>
                <td className={bodyCell}>
                  <p>{row.destination}</p>
                  {row.purchaseId ? (
                    <p className="text-xs text-muted-foreground">Dari pembelian</p>
                  ) : null}
                </td>
                <td className={bodyCell}>{row.createdBy}</td>
                <td className={cn(bodyCell, statusCell)}>
                  <ShipmentStatusBadge status={row.status} since={row.date} />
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
          />
        )}
      </SectionCard>
    </>
  );
}
