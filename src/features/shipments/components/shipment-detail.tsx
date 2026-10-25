import Link from "next/link";

import { FlashToast } from "@/components/shared/flash-toast";
import { ArrowLeft, ArrowRight, Pencil } from "lucide-react";

import { cardClass, SectionCard } from "@/components/shared/section-card";
import { headCell, bodyCell } from "@/components/shared/table-styles";
import { CancelShipmentButton } from "@/features/shipments/components/cancel-shipment-button";
import { formatDateKey, formatQuantity, formatRupiah, formatUnit } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ShipmentDetail as Detail } from "@/server/services/shipment-queries";
import { PageHeader } from "@/components/layout/page-header";

export function ShipmentDetail({ shipment, justSaved }: { shipment: Detail; justSaved: boolean }) {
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
          message={`Pengiriman tersimpan. Stok sudah berpindah dari Pusat ke ${shipment.destination}.`}
        />
      ) : null}

      <PageHeader
        title={
          <>
            Pusat <ArrowRight className="size-5 text-muted-foreground" aria-hidden />{" "}
            {shipment.destination}
          </>
        }
        description={`Dikirim ${formatDateKey(shipment.date)} · dicatat ${shipment.createdBy}${shipment.note ? ` · ${shipment.note}` : ""}`}
      >
        <Link
          href={`/super/stock/shipments/${shipment.id}/edit`}
          className="inline-flex h-11 items-center gap-1.5 rounded-lg border bg-card px-fib-2 text-sm font-medium shadow-xs transition-colors hover:bg-surface"
        >
          <Pencil className="size-4" aria-hidden />
          Ubah
        </Link>
        <CancelShipmentButton shipmentId={shipment.id} destination={shipment.destination} />
      </PageHeader>

      <section aria-label="Ringkasan" className="grid gap-fib-2 sm:grid-cols-2">
        <div className={cn(cardClass, "flex flex-col gap-1 p-fib-3")}>
          <p className="text-sm text-muted-foreground">
            Keluar Pusat dan masuk {shipment.destination}
          </p>
          <p className="text-xl font-semibold">{formatDateKey(shipment.date)}</p>
        </div>
        <div className={cn(cardClass, "flex flex-col gap-1 p-fib-3")}>
          <p className="text-sm text-muted-foreground">Nilai menurut harga master</p>
          <p className="text-xl font-semibold">{formatRupiah(Number(shipment.totalMasterValue))}</p>
        </div>
      </section>

      <SectionCard title="Barang">
        <table className="hidden w-full table-fixed border-collapse md:table">
          <colgroup>
            {[50, 25, 25].map((width, index) => (
              <col key={index} style={{ width: `${width}%` }} />
            ))}
          </colgroup>
          <thead>
            <tr className="bg-surface">
              <th scope="col" className={headCell}>
                Barang
              </th>
              <th scope="col" className={headCell}>
                Jumlah
              </th>
              <th scope="col" className={headCell}>
                Nilai
              </th>
            </tr>
          </thead>
          <tbody>
            {shipment.items.map((line) => (
              <tr key={line.itemId} className="border-b">
                <td className={bodyCell}>
                  <p className="font-medium">{line.name}</p>
                  <p className="text-xs text-muted-foreground">{line.code}</p>
                </td>
                <td className={bodyCell}>
                  {formatQuantity(Number(line.quantity), formatUnit(line.unit))}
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
              className="flex items-start justify-between gap-fib-2 border-b py-fib-2 first:pt-0"
            >
              <span className="font-medium">{line.name}</span>
              <span className="font-medium">
                {formatQuantity(Number(line.quantity), formatUnit(line.unit))}
              </span>
            </li>
          ))}
        </ul>
      </SectionCard>
    </>
  );
}
