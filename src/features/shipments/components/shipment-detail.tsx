import Link from "next/link";

import { FlashToast } from "@/components/shared/flash-toast";
import { ArrowLeft, ArrowRight, Lock, Pencil, ShoppingCart } from "lucide-react";

import { cardClass, SectionCard } from "@/components/shared/section-card";
import { headCell, bodyCell } from "@/components/shared/table-styles";
import { CancelShipmentButton } from "@/features/shipments/components/cancel-shipment-button";
import { ShipmentStatusBadge } from "@/features/shipments/components/shipment-status";
import { ShortfallResolver } from "@/features/shipments/components/shortfall-resolver";
import {
  formatDateKey,
  formatDateTime,
  formatQuantity,
  formatRupiah,
  formatUnit,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ShipmentDetail as Detail } from "@/server/services/shipment-queries";
import { PageHeader } from "@/components/layout/page-header";

type Line = Detail["items"][number];

const qty = (value: string, unit: string) => formatQuantity(Number(value), formatUnit(unit));

// Kolom "Diterima": jumlah dari outlet, selisihnya, dan keputusan Super Admin atas selisih itu.
function ReceivedCell({ line, waiting }: { line: Line; waiting: boolean }) {
  if (waiting || line.receivedQuantity === null) {
    return <span className="text-muted-foreground">Belum diterima</span>;
  }
  return (
    <div className="flex flex-col gap-fib-1">
      <span>{qty(line.receivedQuantity, line.unit)}</span>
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
  const waiting = shipment.status === "in_transit";
  const fromPurchase = shipment.purchaseId !== null;
  return (
    <>
      <Link
        href="/super/stock/shipments"
        className="inline-flex items-center gap-1.5 self-start text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Semua pengiriman
      </Link>
      {justSaved ? (
        <FlashToast
          message={`Pengiriman tersimpan. Stok Gudang Pusat sudah berkurang; stok ${shipment.destination} bertambah setelah outlet menekan Diterima.`}
        />
      ) : null}

      <PageHeader
        title={
          <>
            {fromPurchase ? "Pembelian" : "Pusat"}{" "}
            <ArrowRight className="size-5 text-muted-foreground" aria-hidden />{" "}
            {shipment.destination} <ShipmentStatusBadge status={shipment.status} />
          </>
        }
        description={`Dikirim ${formatDateKey(shipment.date)} · dicatat ${shipment.createdBy}${shipment.note ? ` · ${shipment.note}` : ""}`}
      >
        {fromPurchase ? (
          <Link
            href={`/super/stock/purchases/${shipment.purchaseId}`}
            className="inline-flex h-11 items-center gap-1.5 rounded-lg border bg-card px-fib-2 text-sm font-medium shadow-xs transition-colors hover:bg-surface"
          >
            <ShoppingCart className="size-4" aria-hidden />
            Lihat pembelian
          </Link>
        ) : waiting ? (
          <>
            <Link
              href={`/super/stock/shipments/${shipment.id}/edit`}
              className="inline-flex h-11 items-center gap-1.5 rounded-lg border bg-card px-fib-2 text-sm font-medium shadow-xs transition-colors hover:bg-surface"
            >
              <Pencil className="size-4" aria-hidden />
              Ubah
            </Link>
            <CancelShipmentButton shipmentId={shipment.id} destination={shipment.destination} />
          </>
        ) : null}
      </PageHeader>

      <section aria-label="Ringkasan" className="grid gap-fib-2 sm:grid-cols-2">
        <div className={cn(cardClass, "flex flex-col gap-1 p-fib-3")}>
          <p className="text-sm text-muted-foreground">
            {waiting ? `Sedang diantar ke ${shipment.destination}` : "Diterima"}
          </p>
          <p className="text-xl font-semibold">
            {waiting
              ? "Menunggu outlet menekan Diterima"
              : shipment.receivedAt
                ? formatDateTime(shipment.receivedAt)
                : formatDateKey(shipment.date)}
          </p>
          {!waiting && shipment.receivedBy ? (
            <p className="text-sm text-muted-foreground">oleh {shipment.receivedBy}</p>
          ) : null}
          {shipment.receiptNote ? (
            <p className="text-sm">Alasan kurang dari outlet: {shipment.receiptNote}</p>
          ) : null}
        </div>
        <div className={cn(cardClass, "flex flex-col gap-1 p-fib-3")}>
          <p className="text-sm text-muted-foreground">Nilai dikirim menurut harga master</p>
          <p className="text-xl font-semibold">{formatRupiah(Number(shipment.totalMasterValue))}</p>
        </div>
      </section>

      {fromPurchase ? (
        <p className="text-sm text-muted-foreground">
          Kiriman ini dibuat otomatis dari pembelian langsung ke {shipment.destination}, jadi tidak
          mengurangi stok Gudang Pusat.{" "}
          {waiting ? "Untuk mengubah atau membatalkannya, ubah pembeliannya." : ""}
        </p>
      ) : null}
      {!waiting ? (
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Lock className="size-4" aria-hidden />
          Kiriman yang sudah diterima tidak bisa diubah. Barang yang kurang diputuskan per barang di
          bawah.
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
            <tr className="bg-surface">
              <th scope="col" className={headCell}>
                Barang
              </th>
              <th scope="col" className={headCell}>
                Dikirim
              </th>
              <th scope="col" className={headCell}>
                Diterima
              </th>
              <th scope="col" className={headCell}>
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
                <td className={bodyCell}>{qty(line.quantity, line.unit)}</td>
                <td className={bodyCell}>
                  <ReceivedCell line={line} waiting={waiting} />
                </td>
                <td className={bodyCell}>
                  {line.masterValue ? formatRupiah(Number(line.masterValue)) : "-"}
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
                <span className="font-medium">Dikirim {qty(line.quantity, line.unit)}</span>
              </div>
              <ReceivedCell line={line} waiting={waiting} />
            </li>
          ))}
        </ul>
      </SectionCard>
    </>
  );
}
