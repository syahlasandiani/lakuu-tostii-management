import Link from "next/link";
import { ChevronRight, FileText, Truck } from "lucide-react";

import { BackLink } from "@/components/shared/back-link";
import { PageHeader } from "@/components/layout/page-header";
import { SectionTabs } from "@/components/shared/section-tabs";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { ReceiveForm } from "@/features/shipments/components/receive-form";
import {
  ReceiptSignatureForm,
  ReceiverArchiveCard,
} from "@/features/shipments/components/receipt-signature";
import { ShipmentStatusBadge } from "@/features/shipments/components/shipment-status";
import { formatDateKey, formatDateTime, formatQuantity, formatUnit } from "@/lib/format";
import { formatPersonName } from "@/lib/person-name";
import { cn } from "@/lib/utils";
import type {
  IncomingShipmentDetail,
  IncomingShipmentRow,
} from "@/server/services/shipment-queries";

function itemsLabel(row: IncomingShipmentRow) {
  const more = row.itemCount - 2;
  return more > 0 ? `${row.itemSummary} +${more} lainnya` : row.itemSummary;
}

// Status tidak ditulis per baris kecuali dibatalkan: judul kelompoknya ("Belum diterima", "Disiapkan di
// Gudang Pusat", atau "Riwayat") sudah menyatakannya. Kiriman yang sudah diterima cukup menampilkan
// kapan dan oleh siapa.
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
                {row.number} · {row.purchaseId ? "Dari pembelian · " : ""}
                {row.status === "prepared"
                  ? `Tanggal kirim ${formatDateKey(row.date)}`
                  : row.status === "cancelled"
                    ? `Dibatalkan · dikirim ${formatDateKey(row.date)}`
                    : row.receivedAt
                      ? `Diterima ${formatDateTime(row.receivedAt)}${row.receivedBy ? ` · ${row.receivedBy}` : ""}`
                      : `Dikirim ${formatDateKey(row.date)}`}
              </span>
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
  // Kiriman yang masih disiapkan di Pusat tampil terpisah supaya outlet tahu barang akan datang,
  // tetapi belum bisa diterima dan tidak dihitung sebagai "Belum diterima" (sama dengan Dashboard).
  const waiting = rows.filter((row) => row.status === "in_transit");
  const prepared = rows.filter((row) => row.status === "prepared");
  const done = rows.filter((row) => row.status !== "in_transit" && row.status !== "prepared");
  return (
    <>
      <PageHeader title="Pengiriman" />
      <SectionTabs section="outletShipping" />
      {waiting.length === 0 && prepared.length === 0 ? (
        <EmptyState icon={Truck} title="Tidak ada kiriman yang menunggu" />
      ) : null}
      {waiting.length > 0 ? (
        <SectionCard title={`Belum diterima (${waiting.length})`}>
          <ShipmentRows rows={waiting} />
        </SectionCard>
      ) : null}
      {prepared.length > 0 ? (
        <SectionCard title={`Disiapkan di Gudang Pusat (${prepared.length})`}>
          <ShipmentRows rows={prepared} />
        </SectionCard>
      ) : null}
      {done.length > 0 ? (
        <SectionCard title="Riwayat (14 hari terakhir)">
          <ShipmentRows rows={done} />
        </SectionCard>
      ) : null}
    </>
  );
}

export function IncomingShipmentView({ shipment }: { shipment: IncomingShipmentDetail }) {
  const waiting = shipment.status === "in_transit";
  const prepared = shipment.status === "prepared";
  return (
    <>
      <BackLink href="/outlet/shipments">Semua kiriman</BackLink>
      <PageHeader
        title={
          <>
            Kiriman {formatDateKey(shipment.date)}{" "}
            <ShipmentStatusBadge status={shipment.status} since={shipment.date} />
          </>
        }
        description={[
          shipment.number,
          shipment.purchaseId ? "Dari pembelian" : "Dari Gudang Pusat",
          shipment.request ? `untuk permintaan ${shipment.request.number}` : null,
          shipment.carrierName ? `pengantar ${formatPersonName(shipment.carrierName)}` : null,
          `dicatat ${shipment.createdBy}`,
          shipment.note,
        ]
          .filter(Boolean)
          .join(" · ")}
      >
        {/* Surat jalan yang sama dengan kertas yang dibawa pengantar, untuk dicocokkan. */}
        <Link
          href={`/delivery-notes/${shipment.id}`}
          className="inline-flex h-11 items-center gap-1.5 rounded-lg border bg-card px-fib-2 text-sm font-medium transition-colors hover:bg-surface"
        >
          <FileText className="size-4" aria-hidden />
          Surat jalan
        </Link>
      </PageHeader>

      {waiting ? (
        <ReceiveForm shipmentId={shipment.id} items={shipment.items} />
      ) : prepared ? (
        // Barang masih disiapkan di Gudang Pusat: belum bisa diterima sampai Super Admin menekan Kirim.
        <SectionCard>
          <p className="text-sm text-muted-foreground">Belum dikirim dari Gudang Pusat.</p>
          <ul className="flex flex-col">
            {shipment.items.map((line) => (
              <li
                key={line.itemId}
                className="flex items-start justify-between gap-fib-2 border-b py-fib-2 last:border-0"
              >
                <span className="font-medium">{line.name}</span>
                <span className="text-sm text-muted-foreground">
                  {formatQuantity(Number(line.quantity), formatUnit(line.unit))}
                </span>
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : shipment.cancellation ? (
        // Kiriman dibatalkan sebelum sampai: tidak ada barang yang perlu diterima.
        <SectionCard>
          <p className="text-sm text-muted-foreground">
            Dibatalkan {formatDateTime(shipment.cancellation.at)}
            {shipment.cancellation.by ? ` oleh ${shipment.cancellation.by}` : ""}. Alasan:{" "}
            {shipment.cancellation.reason}
          </p>
          <ul className="flex flex-col">
            {shipment.items.map((line) => (
              <li
                key={line.itemId}
                className="flex items-start justify-between gap-fib-2 border-b py-fib-2 last:border-0"
              >
                <span className="font-medium">{line.name}</span>
                <span className="text-sm text-muted-foreground">
                  {formatQuantity(Number(line.quantity), formatUnit(line.unit))}
                </span>
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : (
        <SectionCard>
          <p className="text-sm text-muted-foreground">
            Diterima {shipment.receivedAt ? formatDateTime(shipment.receivedAt) : ""}
            {(shipment.receiver?.name ?? shipment.receivedBy)
              ? ` oleh ${shipment.receiver?.name ?? shipment.receivedBy}`
              : ""}
            .{shipment.receiptNote ? ` Alasan kurang: ${shipment.receiptNote}` : ""}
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
                      <span className="text-xs text-warning">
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
      {/* Setelah diterima: arsip nama dan tanda tangan penerima (sekali isi). */}
      {waiting || prepared || shipment.cancellation ? null : shipment.receiver ? (
        <ReceiverArchiveCard receiver={shipment.receiver} />
      ) : (
        <ReceiptSignatureForm shipmentId={shipment.id} />
      )}
    </>
  );
}
