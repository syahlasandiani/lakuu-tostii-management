import Link from "next/link";

import { BackLink } from "@/components/shared/back-link";
import { FlashToast } from "@/components/shared/flash-toast";
import { ChevronRight, FileText, Pencil, TrendingUp } from "lucide-react";

import { SectionCard } from "@/components/shared/section-card";
import { SummaryStrip } from "@/components/shared/summary-strip";
import { cn } from "@/lib/utils";
import { headCell, headRow, bodyCell, numberCell } from "@/components/shared/table-styles";
import { ShipmentStatusBadge } from "@/features/shipments/components/shipment-status";
import { formatDateKey, formatPrice, formatQuantity, formatRupiah, formatUnit } from "@/lib/format";
import { formatIncrease } from "@/lib/price-alert";
import type { PurchaseDetail as Detail } from "@/server/services/purchase-queries";
import { PageHeader } from "@/components/layout/page-header";

// Tanda harga naik melewati ambang dibanding rata-rata pembelian 90 hari (Tahap 2 #8).
function PriceIncreaseNote({ line }: { line: Detail["items"][number] }) {
  if (line.increase === null || line.averagePrice === null) return null;
  return (
    <span className="mt-0.5 block text-right text-xs text-warning">
      <span className="inline-flex items-center gap-1 font-medium">
        <TrendingUp className="size-3.5 shrink-0" aria-hidden />
        Naik {formatIncrease(line.increase)}
      </span>
      <span className="block whitespace-nowrap">
        rata-rata {formatRupiah(Math.round(Number(line.averagePrice)))}
      </span>
    </span>
  );
}

export function PurchaseDetail({ purchase, flash }: { purchase: Detail; flash: string | null }) {
  const difference = Number(purchase.totalAmount) - Number(purchase.totalLines);

  return (
    <>
      <BackLink href="/super/stock/purchases">Semua pembelian</BackLink>
      {flash ? <FlashToast message={flash} /> : null}

      <PageHeader
        title={`Pembelian ${formatDateKey(purchase.date)}`}
        description={`Dicatat ${purchase.createdBy}${purchase.note ? ` · ${purchase.note}` : ""}`}
      >
        <Link
          href={`/super/stock/purchases/${purchase.id}/edit`}
          className="inline-flex h-11 items-center gap-1.5 self-start rounded-lg border bg-card px-fib-2 text-sm font-medium transition-colors hover:bg-surface"
        >
          <Pencil className="size-4" aria-hidden />
          Ubah pembelian
        </Link>
      </PageHeader>

      <SummaryStrip
        label="Ringkasan"
        items={[
          { label: "Total nota (uang keluar)", value: formatRupiah(Number(purchase.totalAmount)) },
          {
            label: "Jumlah harga barang",
            value: formatRupiah(Number(purchase.totalLines)),
            note:
              purchase.unpricedCount > 0
                ? `${purchase.unpricedCount} barang belum punya harga`
                : undefined,
          },
          {
            label: "Selisih nota dan barang",
            value: `${difference > 0 ? "+" : ""}${formatRupiah(difference)}`,
            // Selisih baru perlu diperiksa bila tidak nol (ongkos, potongan, atau salah ketik).
            tone: difference === 0 ? "muted" : "warning",
          },
        ]}
      />

      <SectionCard title="Barang">
        <table className="w-full table-fixed border-collapse">
          <colgroup>
            {[27, 14, 11, 20, 13, 15].map((width, index) => (
              <col key={index} style={{ width: `${width}%` }} />
            ))}
          </colgroup>
          <thead>
            <tr className={headRow}>
              <th scope="col" className={headCell}>
                Barang
              </th>
              <th scope="col" className={headCell}>
                Gudang tujuan
              </th>
              <th scope="col" className={cn(headCell, numberCell)}>
                Jumlah
              </th>
              <th scope="col" className={headCell}>
                Tempat beli
              </th>
              <th scope="col" className={cn(headCell, numberCell)}>
                Harga
              </th>
              <th scope="col" className={cn(headCell, numberCell)}>
                Per satuan
              </th>
            </tr>
          </thead>
          <tbody>
            {purchase.items.map((line, index) => (
              <tr key={index} className="border-b">
                <td className={bodyCell}>
                  <p className="font-medium">{line.name}</p>
                  <p className="text-xs text-muted-foreground">{line.code}</p>
                  {line.expiresOn ? (
                    <p className="text-xs text-muted-foreground">
                      Kedaluwarsa {formatDateKey(line.expiresOn)}
                    </p>
                  ) : null}
                </td>
                <td className={bodyCell}>{line.warehouse}</td>
                <td className={cn(bodyCell, numberCell)}>
                  {formatQuantity(Number(line.quantity), formatUnit(line.unit))}
                </td>
                <td className={bodyCell}>
                  <span className="block truncate">{line.store ?? "–"}</span>
                </td>
                <td className={cn(bodyCell, numberCell)}>
                  {line.lineTotal ? formatRupiah(Number(line.lineTotal)) : "–"}
                </td>
                <td className={cn(bodyCell, numberCell)}>
                  <span className="whitespace-nowrap">
                    {line.unitPrice
                      ? `${formatPrice(Number(line.unitPrice))} / ${formatUnit(line.unit)}`
                      : "–"}
                  </span>
                  <PriceIncreaseNote line={line} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </SectionCard>
      <SectionCard title="Nota">
        <ul className="grid gap-fib-2 sm:grid-cols-3 xl:grid-cols-4">
          {purchase.receipts.map((receipt, index) => (
            <li key={receipt.id}>
              <a
                href={`/api/receipts/${receipt.id}`}
                target="_blank"
                rel="noreferrer"
                className="group flex flex-col overflow-hidden rounded-lg border transition-colors duration-150 ease-out hover:border-foreground/25"
              >
                <span className="flex h-28 items-center justify-center bg-surface text-muted-foreground">
                  {receipt.isPdf ? (
                    <FileText className="size-8" aria-hidden />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element -- dialirkan lewat server khusus Super Admin
                    <img
                      src={`/api/receipts/${receipt.id}`}
                      alt={`Nota ${index + 1}, ${formatRupiah(Number(receipt.amount))}`}
                      className="size-full object-cover"
                    />
                  )}
                </span>
                <span className="flex items-center justify-between gap-fib-1 p-fib-2 text-sm">
                  <span className="truncate text-muted-foreground group-hover:text-foreground">
                    {receipt.fileName}
                  </span>
                  <span className="shrink-0 font-medium">
                    {formatRupiah(Number(receipt.amount))}
                  </span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      </SectionCard>

      {purchase.shipments.length > 0 ? (
        <SectionCard title="Kiriman ke outlet">
          <ul className="flex flex-col">
            {purchase.shipments.map((shipment) => (
              <li key={shipment.id} className="border-b last:border-0">
                <Link
                  href={`/super/stock/shipments/${shipment.id}`}
                  className="flex items-center justify-between gap-fib-2 py-fib-2"
                >
                  <span className="flex flex-wrap items-center gap-fib-1">
                    <span className="font-medium">
                      Kiriman {shipment.number} ke {shipment.destination}
                    </span>
                    <ShipmentStatusBadge status={shipment.status} />
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : null}
    </>
  );
}
