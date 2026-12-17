import Link from "next/link";

import { BackLink } from "@/components/shared/back-link";
import { FlashToast } from "@/components/shared/flash-toast";
import { ArrowRight, PackagePlus, FileText, Lock, Pencil, ShoppingCart } from "lucide-react";

import { SectionCard } from "@/components/shared/section-card";
import { formatPersonName } from "@/lib/person-name";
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
function ReceivedCell({ line, waiting }: { line: Line; waiting: boolean }) {
  if (line.receivedQuantity === null) {
    return (
      <span className="text-muted-foreground">{waiting ? "Belum diterima" : "Dibatalkan"}</span>
    );
  }
  return (
    <div className={"flex flex-col items-end gap-fib-1"}>
      <span>{qty(line.receivedQuantity, line.unit)}</span>
      {line.shortfall ? (
        <>
          <span className="text-sm font-medium text-warning">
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

export function ShipmentDetail({ shipment, flash }: { shipment: Detail; flash: string | null }) {
  const prepared = shipment.status === "prepared";
  const inTransit = shipment.status === "in_transit";
  // Belum diterima dan belum dibatalkan: masih disiapkan atau sedang dikirim.
  const waiting = prepared || inTransit;
  // Baris tanpa harga tidak masuk nilai dikirim; jumlahnya disebut supaya total tidak menyesatkan.
  const unpriced = shipment.items.filter((line) => line.value === null).length;
  const cancellation = shipment.cancellation;
  const fromPurchase = shipment.purchaseId !== null;
  return (
    <>
      <BackLink href="/super/stock/shipments">Semua kiriman</BackLink>
      {flash ? <FlashToast message={flash} /> : null}

      <PageHeader
        title={
          <>
            {fromPurchase ? "Pembelian" : "Pusat"}{" "}
            <ArrowRight className="size-5 text-muted-foreground" aria-hidden />{" "}
            {shipment.destination}{" "}
            <ShipmentStatusBadge status={shipment.status} since={shipment.date} />
          </>
        }
        description={[
          shipment.number,
          `Tanggal kirim ${formatDateKey(shipment.date)}`,
          shipment.carrierName ? `pengantar ${formatPersonName(shipment.carrierName)}` : null,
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
            <CancelShipmentButton
              shipmentId={shipment.id}
              number={shipment.number}
              destination={shipment.destination}
              itemCount={shipment.items.length}
              requestNumber={shipment.request?.number ?? null}
            />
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
              ? // Statusnya sudah tertulis di judul; kartu ini menyebut isinya.
                {
                  label: "Isi kiriman",
                  value: `${shipment.items.length} barang`,
                }
              : inTransit
                ? {
                    label: `Dikirim ke ${shipment.destination}`,
                    value: shipment.shippedAt
                      ? formatDateTime(shipment.shippedAt)
                      : formatDateKey(shipment.date),
                    note: shipment.shippedBy ? `oleh ${shipment.shippedBy}` : undefined,
                  }
                : {
                    label: "Diterima",
                    value: shipment.receivedAt
                      ? formatDateTime(shipment.receivedAt)
                      : formatDateKey(shipment.date),
                    note: [
                      (shipment.receiver?.name ?? shipment.receivedBy)
                        ? `oleh ${shipment.receiver?.name ?? shipment.receivedBy}`
                        : null,
                      shipment.receiptNote
                        ? `Alasan kurang dari outlet: ${shipment.receiptNote}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · "),
                  },
          {
            label: "Nilai dikirim",
            value: formatRupiah(Number(shipment.totalValue)),
            note:
              unpriced > 0
                ? `${unpriced} barang belum ada harga, tidak dihitung`
                : "Harga rata-rata",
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
        <table className="w-full table-fixed border-collapse">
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
                  {line.value ? formatRupiah(Number(line.value)) : "–"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </SectionCard>
    </>
  );
}
