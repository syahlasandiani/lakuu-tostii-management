import Link from "next/link";
import { ArrowRight, Plus, Truck } from "lucide-react";

import { AutoSubmitForm } from "@/components/shared/auto-submit-form";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { MonthForm } from "@/features/finance/components/month-form";
import { formatDateKey } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ShipmentListRow } from "@/server/services/shipment-queries";

const headCell =
  "h-[3.4375rem] px-fib-2 text-left text-xs font-medium first:rounded-l-lg last:rounded-r-lg";
const bodyCell = "h-[4.25rem] px-fib-2 text-sm";

export function ShipmentStatusBadge({ cancelled }: { cancelled: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-full px-fib-2 text-xs font-medium whitespace-nowrap",
        cancelled ? "bg-zinc-100 text-zinc-700" : "bg-emerald-50 text-emerald-700",
      )}
    >
      <span
        className={cn("size-1.5 rounded-full", cancelled ? "bg-zinc-500" : "bg-emerald-600")}
        aria-hidden
      />
      {cancelled ? "Dibatalkan" : "Terkirim"}
    </span>
  );
}

function itemsLabel(row: ShipmentListRow) {
  const more = row.itemCount - 2;
  return more > 0 ? `${row.itemSummary} +${more} lainnya` : row.itemSummary;
}

function arrivalLabel(row: ShipmentListRow) {
  return row.effectiveDate === row.date
    ? null
    : `Dihitung masuk ${formatDateKey(row.effectiveDate)}`;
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
      <div className="flex flex-col gap-fib-2 lg:flex-row lg:items-center lg:justify-between">
        <h1 className="text-xl">Pengiriman</h1>
        <Link
          href="/super/stock/shipments/new"
          className="inline-flex h-11 items-center gap-1.5 self-start rounded-lg bg-primary px-fib-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
        >
          <Plus className="size-4" aria-hidden />
          Kirim barang
        </Link>
      </div>

      <SectionCard>
        <div className="flex flex-wrap items-end gap-fib-2">
          <MonthForm
            action="/super/stock/shipments"
            month={month}
            hidden={outlet ? { outlet: outlet } : undefined}
          />
          <AutoSubmitForm
            action="/super/stock/shipments"
            className="flex flex-wrap items-end gap-fib-1"
          >
            <input type="hidden" name="month" value={month} />
            <label className="flex flex-col gap-fib-1 text-sm font-medium">
              Outlet tujuan
              <select
                name="outlet"
                defaultValue={outlet}
                className="h-11 rounded-lg border border-input bg-card px-fib-2 text-sm shadow-xs"
              >
                <option value="">Semua</option>
                {outlets.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name}
                  </option>
                ))}
              </select>
            </label>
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
                {[17, 35, 15, 15, 15, 3].map((width, index) => (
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
                    <span className="sr-only">Detail</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.id}
                    className="relative border-b transition-colors hover:bg-surface/60"
                  >
                    <td className={bodyCell}>
                      {formatDateKey(row.date)}
                      {arrivalLabel(row) ? (
                        <span className="block text-xs text-muted-foreground">
                          {arrivalLabel(row)}
                        </span>
                      ) : null}
                    </td>
                    <td className={cn(bodyCell, "truncate")}>{itemsLabel(row)}</td>
                    <td className={bodyCell}>{row.destination}</td>
                    <td className={bodyCell}>{row.createdBy}</td>
                    <td className={bodyCell}>
                      <ShipmentStatusBadge cancelled={row.cancelled} />
                    </td>
                    <td className={bodyCell}>
                      <Link
                        href={`/super/stock/shipments/${row.id}`}
                        aria-label={`Detail pengiriman ${formatDateKey(row.date)} ke ${row.destination}`}
                        className="after:absolute after:inset-0"
                      >
                        <ArrowRight className="size-4 text-muted-foreground" aria-hidden />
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
                    <span className="flex min-w-0 flex-col gap-0.5 leading-tight">
                      <span className="truncate font-medium">{itemsLabel(row)}</span>
                      <span className="text-xs text-muted-foreground">
                        {formatDateKey(row.date)} · ke {row.destination}
                      </span>
                    </span>
                    <ShipmentStatusBadge cancelled={row.cancelled} />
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
