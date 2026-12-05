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
    <span className="mt-0.5 block text-right text-xs text-amber-700">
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

export function PurchaseDetail({ purchase, justSaved }: { purchase: Detail; justSaved: boolean }) {
  const difference = Number(purchase.totalAmount) - Number(purchase.totalLines);

  return (
    <>
      <BackLink href="/super/stock/purchases">Semua pembelian</BackLink>
      {justSaved ? <FlashToast message="Pembelian tersimpan." /> : null}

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
                ? `${purchase.unpricedCount} barang belum berharga`
                : undefined,
          },
          {
            label: "Selisih nota dan barang",
            value: `${difference > 0 ? "+" : ""}${formatRupiah(difference)}`,
          },
        ]}
      />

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
                    <span className="font-medium">Ke {shipment.destination}</span>
                    <ShipmentStatusBadge status={shipment.status} />
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : null}

      <SectionCard title="Nota">
        <ul className="grid gap-fib-2 sm:grid-cols-2 xl:grid-cols-3">
          {purchase.receipts.map((receipt) => (
            <li key={receipt.id}>
              <a
                href={`/api/receipts/${receipt.id}`}
                target="_blank"
                rel="noreferrer"
                className="group flex flex-col overflow-hidden rounded-lg border transition-colors duration-150 ease-out hover:border-foreground/25"
              >
                <span className="flex h-44 items-center justify-center bg-surface text-muted-foreground">
                  {receipt.isPdf ? (
                    <FileText className="size-8" aria-hidden />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element -- dialirkan lewat server khusus Super Admin
                    <img
                      src={`/api/receipts/${receipt.id}`}
                      alt={`Nota ${receipt.fileName}`}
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

      <SectionCard title="Barang">
        <table className="hidden w-full table-fixed border-collapse md:table">
          <colgroup>
            {[26, 15, 13, 18, 14, 14].map((width, index) => (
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
                </td>
                <td className={bodyCell}>{line.warehouse}</td>
                <td className={cn(bodyCell, numberCell)}>
                  {formatQuantity(Number(line.quantity), formatUnit(line.unit))}
                </td>
                <td className={bodyCell}>
                  <span className="block truncate">{line.store ?? "–"}</span>
                  {line.expiresOn ? (
                    <span className="block text-xs text-muted-foreground">
                      Kedaluwarsa {formatDateKey(line.expiresOn)}
                    </span>
                  ) : null}
                </td>
                <td className={cn(bodyCell, numberCell)}>
                  {line.lineTotal ? formatRupiah(Number(line.lineTotal)) : "–"}
                </td>
                <td className={cn(bodyCell, numberCell)}>
                  {line.unitPrice
                    ? `${formatPrice(Number(line.unitPrice))} / ${formatUnit(line.unit)}`
                    : "–"}
                  <PriceIncreaseNote line={line} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <ul className="flex flex-col md:hidden">
          {purchase.items.map((line, index) => (
            <li
              key={index}
              className="flex items-start justify-between gap-fib-2 border-b py-fib-2 first:pt-0"
            >
              <span className="flex min-w-0 flex-col leading-tight">
                <span className="font-medium">{line.name}</span>
                <span className="text-xs text-muted-foreground">
                  Ke {line.warehouse}
                  {line.store ? ` · ${line.store}` : ""}
                  {line.expiresOn ? ` · Kedaluwarsa ${formatDateKey(line.expiresOn)}` : ""}
                </span>
              </span>
              <span className="flex shrink-0 flex-col items-end">
                <span className="font-medium">
                  {formatQuantity(Number(line.quantity), formatUnit(line.unit))}
                </span>
                <span className="text-xs text-muted-foreground">
                  {line.lineTotal ? formatRupiah(Number(line.lineTotal)) : "Belum berharga"}
                </span>
                <PriceIncreaseNote line={line} />
              </span>
            </li>
          ))}
        </ul>
      </SectionCard>
    </>
  );
}
