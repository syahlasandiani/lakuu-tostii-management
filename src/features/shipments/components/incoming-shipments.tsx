import Link from "next/link";
import { ArrowLeft, ChevronRight, Truck } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { cardClass, SectionCard } from "@/components/shared/section-card";
import { ReceiveForm } from "@/features/shipments/components/receive-form";
import { ShipmentStatusBadge } from "@/features/shipments/components/shipment-status";
import { formatDateKey, formatDateTime, formatQuantity, formatUnit } from "@/lib/format";
import { cn } from "@/lib/utils";
import type {
  IncomingShipmentDetail,
  IncomingShipmentRow,
} from "@/server/services/shipment-queries";

function itemsLabel(row: IncomingShipmentRow) {
  const more = row.itemCount - 2;
  return more > 0 ? `${row.itemSummary} +${more} lainnya` : row.itemSummary;
}

function ShipmentRows({ rows }: { rows: IncomingShipmentRow[] }) {
  return (
    <ul className="flex flex-col">
      {rows.map((row) => (
        <li key={row.id} className="border-b last:border-0">
          <Link
            href={`/outlet/shipments/${row.id}`}
            className="flex items-center justify-between gap-fib-2 py-fib-2"
          >
            <span className="flex min-w-0 flex-col gap-1">
              <span className="truncate font-medium">{itemsLabel(row)}</span>
              <span className="text-xs text-muted-foreground">
                {row.purchaseId ? "Dari belanja · " : ""}Dikirim {formatDateKey(row.date)}
                {row.receivedAt
                  ? ` · diterima ${formatDateTime(row.receivedAt)}${row.receivedBy ? ` oleh ${row.receivedBy}` : ""}`
                  : ""}
              </span>
              <ShipmentStatusBadge status={row.status} />
            </span>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}

// Kiriman masuk untuk admin outlet: yang menunggu diperiksa di atas, riwayat 14 hari di bawah.
export function IncomingShipmentList({ rows }: { rows: IncomingShipmentRow[] }) {
  const waiting = rows.filter((row) => row.status === "in_transit");
  const done = rows.filter((row) => row.status !== "in_transit");
  return (
    <>
      <PageHeader
        title="Kiriman Masuk"
        description="Barang yang diantar pemilik, dari Gudang Pusat atau langsung dari belanja. Periksa barangnya, lalu tekan Diterima."
      />
      {waiting.length === 0 ? (
        <EmptyState
          icon={Truck}
          title="Tidak ada kiriman yang menunggu"
          description="Kiriman baru dari pemilik akan muncul di sini."
        />
      ) : (
        <SectionCard title={`Menunggu diterima (${waiting.length})`}>
          <ShipmentRows rows={waiting} />
        </SectionCard>
      )}
      {done.length > 0 ? (
        <SectionCard title="Sudah diterima (14 hari terakhir)">
          <ShipmentRows rows={done} />
        </SectionCard>
      ) : null}
    </>
  );
}

export function IncomingShipmentView({ shipment }: { shipment: IncomingShipmentDetail }) {
  const waiting = shipment.status === "in_transit";
  return (
    <>
      <Link
        href="/outlet/shipments"
        className="inline-flex items-center gap-1.5 self-start text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Semua kiriman
      </Link>
      <PageHeader
        title={
          <>
            Kiriman {formatDateKey(shipment.date)} <ShipmentStatusBadge status={shipment.status} />
          </>
        }
        description={`${shipment.purchaseId ? "Langsung dari belanja" : "Dari Gudang Pusat"} · dicatat ${shipment.createdBy}${shipment.note ? ` · ${shipment.note}` : ""}`}
      />

      {waiting ? (
        <ReceiveForm shipmentId={shipment.id} items={shipment.items} />
      ) : (
        <SectionCard>
          <p className="text-sm text-muted-foreground">
            Diterima {shipment.receivedAt ? formatDateTime(shipment.receivedAt) : ""}
            {shipment.receivedBy ? ` oleh ${shipment.receivedBy}` : ""}.
            {shipment.receiptNote ? ` Alasan kurang: ${shipment.receiptNote}` : ""}
          </p>
          <ul className="flex flex-col">
            {shipment.items.map((line) => {
              const received = Number(line.receivedQuantity ?? 0);
              const short = Number(line.quantity) - received;
              return (
                <li
                  key={line.itemId}
                  className={cn(
                    "flex items-start justify-between gap-fib-2 border-b py-fib-2 last:border-0",
                  )}
                >
                  <span className="flex flex-col gap-0.5">
                    <span className="font-medium">{line.name}</span>
                    <span className="text-xs text-muted-foreground">
                      Dikirim {formatQuantity(Number(line.quantity), formatUnit(line.unit))}
                    </span>
                  </span>
                  <span className="flex flex-col items-end gap-0.5 text-sm">
                    <span className="font-medium">
                      Diterima {formatQuantity(received, formatUnit(line.unit))}
                    </span>
                    {short > 0 ? (
                      <span className="text-xs text-amber-800">
                        Kurang {formatQuantity(short, formatUnit(line.unit))}
                      </span>
                    ) : null}
                  </span>
                </li>
              );
            })}
          </ul>
        </SectionCard>
      )}
    </>
  );
}

// Kartu ringkas di beranda admin outlet.
export function IncomingShipmentCard({ rows }: { rows: IncomingShipmentRow[] }) {
  const waiting = rows.filter((row) => row.status === "in_transit");
  return (
    <SectionCard
      title="Kiriman masuk"
      action={
        <Link href="/outlet/shipments" className="text-sm font-medium text-primary">
          Lihat semua
        </Link>
      }
    >
      {waiting.length === 0 ? (
        <p className="text-sm text-muted-foreground">Tidak ada kiriman yang menunggu diterima.</p>
      ) : (
        <div className={cn(cardClass, "bg-amber-50 p-fib-2 text-sm text-amber-900 ring-amber-200")}>
          <p className="font-medium">{waiting.length} kiriman menunggu diperiksa.</p>
          <p>Rekap stok baru bisa dikirim setelah kiriman diterima.</p>
        </div>
      )}
      {waiting.length > 0 ? <ShipmentRows rows={waiting} /> : null}
    </SectionCard>
  );
}
