import Link from "next/link";
import { ChevronRight, FileText, Truck } from "lucide-react";

import { BackLink } from "@/components/shared/back-link";
import { PageHeader } from "@/components/layout/page-header";
import { SectionTabs } from "@/components/shared/section-tabs";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { CardCount } from "@/components/shared/card-count";
import {
  bodyCell,
  headCell,
  headRow,
  itemSummaryText,
  recordColumnsNoLocation,
  statusCell,
} from "@/components/shared/table-styles";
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

// Tabel kiriman masuk, bentuknya sama dengan tabel Kiriman Super Admin dan tab Permintaan di
// sebelahnya (keputusan 20 Desember 2026): Tanggal (nomor surat jalan di bawahnya), Barang, Asal,
// Status, lalu Rincian. Kiriman yang sudah diterima menyebut kapan dan oleh siapa di bawah statusnya.
function ShipmentTable({ rows }: { rows: IncomingShipmentRow[] }) {
  return (
    <table className="w-full table-fixed border-collapse">
      <colgroup>
        {recordColumnsNoLocation.map((width, index) => (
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
            Asal
          </th>
          <th scope="col" className={cn(headCell, statusCell)}>
            Status
          </th>
          <th scope="col" className={headCell}>
            <span className="sr-only">Rincian</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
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
            <td className={bodyCell}>{row.purchaseId ? "Pembelian" : "Pusat"}</td>
            <td className={cn(bodyCell, statusCell)}>
              <ShipmentStatusBadge status={row.status} since={row.date} />
              {row.receivedAt ? (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {formatDateTime(row.receivedAt)}
                  {row.receivedBy ? ` · ${row.receivedBy}` : ""}
                </p>
              ) : null}
            </td>
            <td className={cn(bodyCell, "text-right")}>
              {/* Seluruh baris bisa diklik lewat tautan yang membentang. */}
              <Link
                href={`/outlet/shipments/${row.id}`}
                aria-label={`Rincian kiriman ${row.number}`}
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
  );
}

// Kiriman masuk untuk admin outlet: yang menunggu diperiksa di atas, riwayat 14 hari di bawah.
export function IncomingShipmentList({ rows }: { rows: IncomingShipmentRow[] }) {
  // Kiriman yang masih disiapkan di Pusat tampil terpisah supaya outlet tahu barang akan datang,
  // tetapi belum bisa diterima dan tidak dihitung sebagai "Belum diterima" (sama dengan Dashboard).
  const waiting = rows.filter((row) => row.status === "in_transit");
  const prepared = rows.filter((row) => row.status === "prepared");
  const done = rows.filter((row) => row.status !== "in_transit" && row.status !== "prepared");
  const count = (list: IncomingShipmentRow[]) => (
    <CardCount items={[{ value: list.length, label: "kiriman" }]} />
  );
  return (
    <>
      <PageHeader title="Pengiriman" />
      <SectionTabs section="outletShipping" />
      {waiting.length === 0 && prepared.length === 0 ? (
        <EmptyState icon={Truck} title="Tidak ada kiriman yang menunggu" />
      ) : null}
      {waiting.length > 0 ? (
        <SectionCard title="Belum diterima" action={count(waiting)}>
          <ShipmentTable rows={waiting} />
        </SectionCard>
      ) : null}
      {prepared.length > 0 ? (
        <SectionCard title="Disiapkan di Gudang Pusat" action={count(prepared)}>
          <ShipmentTable rows={prepared} />
        </SectionCard>
      ) : null}
      {done.length > 0 ? (
        <SectionCard title="Riwayat 14 hari terakhir" action={count(done)}>
          <ShipmentTable rows={done} />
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
