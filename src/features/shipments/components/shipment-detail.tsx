import Link from "next/link";

import { BackLink } from "@/components/shared/back-link";
import { FlashToast } from "@/components/shared/flash-toast";
import { ArrowRight, PackagePlus, FileText, Lock, Pencil, ShoppingCart } from "lucide-react";

import { SectionCard } from "@/components/shared/section-card";
import { cn } from "@/lib/utils";
import { headCell, headRow, bodyCell, numberCell } from "@/components/shared/table-styles";
import { CancelShipmentButton } from "@/features/shipments/components/cancel-shipment-button";
import { DispatchShipmentButton } from "@/features/shipments/components/dispatch-shipment-button";
import { ShipmentStatusBadge } from "@/features/shipments/components/shipment-status";
import { ShortfallResolver } from "@/features/shipments/components/shortfall-resolver";
import {
  formatDateKey,
  formatDateTime,
  formatQuantity,
  formatRupiah,
  formatUnit,
} from "@/lib/format";
import type { ShipmentDetail as Detail } from "@/server/services/shipment-queries";
import { PageHeader } from "@/components/layout/page-header";
import { ReceiverArchiveCard } from "@/features/shipments/components/receipt-signature";
import { SummaryStrip } from "@/components/shared/summary-strip";

type Line = Detail["items"][number];

const qty = (value: string, unit: string) => formatQuantity(Number(value), formatUnit(unit));

// Kolom "Diterima": jumlah dari outlet, selisihnya, dan keputusan Super Admin atas selisih itu.
// Di HP tidak ada kepala kolom, jadi jumlahnya diberi label "Diterima".
function ReceivedCell({
  line,
  waiting,
  labelled = false,
}: {
  line: Line;
  waiting: boolean;
  labelled?: boolean;
}) {
  if (line.receivedQuantity === null) {
    return (
      <span className="text-muted-foreground">{waiting ? "Belum diterima" : "Dibatalkan"}</span>
    );
  }
  return (
    <div className={cn("flex flex-col gap-fib-1", !labelled && "items-end")}>
      <span>
        {labelled ? <span className="text-muted-foreground">Diterima </span> : null}
        {qty(line.receivedQuantity, line.unit)}
      </span>
      {line.shortfall ? (
        <>
          <span className="text-sm font-medium text-amber-800">
            Kurang {qty(line.shortfall, line.unit)}
          </span>
          {line.shortfallAction ? (
            <span className="text-xs text-muted-foreground">
              {line.shortfallAction === "returned"
                ? "Dibawa kembali ke Gudang Pusat"
                : "Dicatat hilang atau rusak"}
              {line.resolvedBy ? ` oleh ${line.resolvedBy}` : ""}
              {line.shortfallNote ? `: ${line.shortfallNote}` : ""}
            </span>
          ) : (
            <ShortfallResolver
              shipmentItemId={line.shipmentItemId}
              itemName={line.name}
              shortfallLabel={qty(line.shortfall, line.unit)}
            />
          )}
        </>
      ) : null}
    </div>
  );
}

export function ShipmentDetail({ shipment, justSaved }: { shipment: Detail; justSaved: boolean }) {
  const prepared = shipment.status === "prepared";
  const inTransit = shipment.status === "in_transit";
  // Belum diterima dan belum dibatalkan: masih disiapkan atau sedang dikirim.
  const waiting = prepared || inTransit;
  const cancellation = shipment.cancellation;
  const fromPurchase = shipment.purchaseId !== null;
  return (
    <>
      <BackLink href="/super/stock/shipments">Semua pengiriman</BackLink>
      {justSaved ? <FlashToast message="Pengiriman tersimpan." /> : null}

      <PageHeader
        title={
          <>
            {fromPurchase ? "Pembelian" : "Pusat"}{" "}
            <ArrowRight className="size-5 text-muted-foreground" aria-hidden />{" "}
            {shipment.destination} <ShipmentStatusBadge status={shipment.status} />
          </>
        }
        description={[
          shipment.number,
          `Tanggal kirim ${formatDateKey(shipment.date)}`,
          shipment.carrierName ? `dibawa ${shipment.carrierName}` : null,
          `dicatat ${shipment.createdBy}`,
          shipment.note,
        ]
          .filter(Boolean)
          .join(" · ")}
      >
        <Link
          href={`/delivery-notes/${shipment.id}`}
          className="inline-flex h-11 items-center gap-1.5 rounded-lg border bg-card px-fib-2 text-sm font-medium transition-colors hover:bg-surface"
        >
          <FileText className="size-4" aria-hidden />
          Surat jalan
        </Link>
        {shipment.request ? (
          <Link
            href={`/super/stock/requests/${shipment.request.id}`}
            className="inline-flex h-11 items-center gap-1.5 rounded-lg border bg-card px-fib-2 text-sm font-medium transition-colors hover:bg-surface"
          >
            <PackagePlus className="size-4" aria-hidden />
            Permintaan {shipment.request.number}
          </Link>
        ) : null}
        {fromPurchase ? (
          <Link
            href={`/super/stock/purchases/${shipment.purchaseId}`}
            className="inline-flex h-11 items-center gap-1.5 rounded-lg border bg-card px-fib-2 text-sm font-medium transition-colors hover:bg-surface"
          >
            <ShoppingCart className="size-4" aria-hidden />
            Lihat pembelian
          </Link>
        ) : waiting ? (
          <>
            {/* Isi kiriman hanya bisa diubah selama masih disiapkan di Pusat. */}
            {prepared ? (
              <Link
                href={`/super/stock/shipments/${shipment.id}/edit`}
                className="inline-flex h-11 items-center gap-1.5 rounded-lg border bg-card px-fib-2 text-sm font-medium transition-colors hover:bg-surface"
              >
                <Pencil className="size-4" aria-hidden />
                Ubah
              </Link>
            ) : null}
            <CancelShipmentButton shipmentId={shipment.id} destination={shipment.destination} />
            {prepared ? (
              <DispatchShipmentButton
                shipmentId={shipment.id}
                destination={shipment.destination}
                carrierName={shipment.carrierName}
              />
            ) : null}
          </>
        ) : null}
      </PageHeader>

      <SummaryStrip
        label="Ringkasan"
        items={[
          cancellation
            ? {
                label: "Dibatalkan",
                value: formatDateTime(cancellation.at),
                note: [
                  cancellation.by ? `oleh ${cancellation.by}` : null,
                  `Alasan: ${cancellation.reason}`,
                ]
                  .filter(Boolean)
                  .join(" · "),
              }
            : prepared
              ? {
                  label: "Disiapkan di Gudang Pusat",
                  value: "Belum dikirim",
                  note: "Tekan Kirim saat barang berangkat ke outlet.",
                }
              : inTransit
                ? {
                    label: `Dikirim ke ${shipment.destination}`,
                    value: shipment.shippedAt
                      ? formatDateTime(shipment.shippedAt)
                      : formatDateKey(shipment.date),
                    note: [
                      shipment.shippedBy ? `oleh ${shipment.shippedBy}` : null,
                      "menunggu outlet menekan Diterima",
                    ]
                      .filter(Boolean)
                      .join(" · "),
                  }
                : {
                    label: "Diterima",
                    value: shipment.receivedAt
                      ? formatDateTime(shipment.receivedAt)
                      : formatDateKey(shipment.date),
                    note: [
                      shipment.receivedBy ? `oleh ${shipment.receivedBy}` : null,
                      shipment.receiptNote
                        ? `Alasan kurang dari outlet: ${shipment.receiptNote}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · "),
                  },
          {
            label: "Nilai dikirim menurut harga terakhir",
            value: formatRupiah(Number(shipment.totalMasterValue)),
          },
        ]}
      />

      {fromPurchase ? (
        <p className="text-sm text-muted-foreground">
          {waiting ? "Dibuat dari pembelian. Ubah lewat pembeliannya." : "Dibuat dari pembelian."}
        </p>
      ) : null}
      {shipment.receiver ? <ReceiverArchiveCard receiver={shipment.receiver} /> : null}
      {!prepared && !fromPurchase ? (
        <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
          <Lock className="mt-[0.3em] size-4 shrink-0" aria-hidden />
          {cancellation
            ? "Sudah dibatalkan, tidak bisa diubah."
            : inTransit
              ? "Sudah dikirim, isinya tidak bisa diubah. Batalkan bila keliru."
              : "Sudah diterima, tidak bisa diubah."}
        </p>
      ) : null}

      <SectionCard title="Barang">
        <table className="hidden w-full table-fixed border-collapse md:table">
          <colgroup>
            {[34, 18, 30, 18].map((width, index) => (
              <col key={index} style={{ width: `${width}%` }} />
            ))}
          </colgroup>
          <thead>
            <tr className={headRow}>
              <th scope="col" className={headCell}>
                Barang
              </th>
              <th scope="col" className={cn(headCell, numberCell)}>
                Dikirim
              </th>
              <th scope="col" className={cn(headCell, numberCell)}>
                Diterima
              </th>
              <th scope="col" className={cn(headCell, numberCell)}>
                Nilai
              </th>
            </tr>
          </thead>
          <tbody>
            {shipment.items.map((line) => (
              <tr key={line.itemId} className="border-b align-top">
                <td className={bodyCell}>
                  <p className="font-medium">{line.name}</p>
                  <p className="text-xs text-muted-foreground">{line.code}</p>
                </td>
                <td className={cn(bodyCell, numberCell)}>{qty(line.quantity, line.unit)}</td>
                <td className={cn(bodyCell, numberCell)}>
                  <ReceivedCell line={line} waiting={waiting} />
                </td>
                <td className={cn(bodyCell, numberCell)}>
                  {line.masterValue ? formatRupiah(Number(line.masterValue)) : "–"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <ul className="flex flex-col md:hidden">
          {shipment.items.map((line) => (
            <li
              key={line.itemId}
              className="flex flex-col gap-fib-1 border-b py-fib-2 first:pt-0 last:border-0"
            >
              <div className="flex items-start justify-between gap-fib-2">
                <span className="font-medium">{line.name}</span>
                <span className="shrink-0 text-sm text-muted-foreground">
                  Dikirim {qty(line.quantity, line.unit)}
                </span>
              </div>
              <ReceivedCell line={line} waiting={waiting} labelled />
            </li>
          ))}
        </ul>
      </SectionCard>
    </>
  );
}
