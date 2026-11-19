import Link from "next/link";
import { ArrowRight, Plus, Truck, ChevronRight } from "lucide-react";

import { AutoSubmitForm } from "@/components/shared/auto-submit-form";
import { EmptyState } from "@/components/shared/empty-state";
import { Select } from "@/components/shared/select";
import { SectionCard } from "@/components/shared/section-card";
import { headCell, bodyCell } from "@/components/shared/table-styles";
import { MonthForm } from "@/features/finance/components/month-form";
import { ShipmentStatusBadge } from "@/features/shipments/components/shipment-status";
import { formatDateKey } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ShipmentListRow } from "@/server/services/shipment-queries";
import { PageHeader } from "@/components/layout/page-header";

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
          Kirim barang
        </Link>
      </PageHeader>

      <SectionCard>
        <div className="flex flex-wrap items-center gap-fib-2">
          <MonthForm
            action="/super/stock/shipments"
            month={month}
            hidden={outlet ? { outlet: outlet } : undefined}
          />
          <AutoSubmitForm action="/super/stock/shipments" className="sm:ml-auto">
            <input type="hidden" name="month" value={month} />
            <Select
              name="outlet"
              defaultValue={outlet}
              aria-label="Saring menurut outlet tujuan"
              wrapperClassName="w-56"
            >
              <option value="">Semua outlet tujuan</option>
              {outlets.map((option) => (
                <option key={option.id} value={option.id}>
                  Ke {option.name}
                </option>
              ))}
            </Select>
          </AutoSubmitForm>
        </div>

        {rows.length === 0 ? (
          <EmptyState
            plain
            icon={Truck}
            title="Belum ada pengiriman"
            description={`Tidak ada pengiriman tercatat untuk ${monthLabel}.`}
          />
        ) : (
          <>
            <table className="hidden w-full table-fixed border-collapse lg:table">
              <colgroup>
                {[14, 30, 15, 15, 16, 10].map((width, index) => (
                  <col key={index} style={{ width: `${width}%` }} />
                ))}
              </colgroup>
              <thead>
                <tr className="bg-surface">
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
                    <td className={bodyCell}>{formatDateKey(row.date)}</td>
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
                        {formatDateKey(row.date)} · ke {row.destination}
                        {row.purchaseId ? " · dari pembelian" : ""}
                      </span>
                      <ShipmentStatusBadge status={row.status} />
                    </span>
                    <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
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
