import Link from "next/link";

import { BackLink } from "@/components/shared/back-link";
import { FlashToast } from "@/components/shared/flash-toast";
import { ChevronRight, FileText, Pencil } from "lucide-react";

import { SectionCard } from "@/components/shared/section-card";
import { cn } from "@/lib/utils";
import { headCell, headRow, bodyCell, numberCell } from "@/components/shared/table-styles";
import { ShipmentStatusBadge } from "@/features/shipments/components/shipment-status";
import { formatDateKey, formatQuantity, formatUnit } from "@/lib/format";
import type { PurchaseDetail as Detail } from "@/server/services/purchase-queries";
import { PageHeader } from "@/components/layout/page-header";

export function PurchaseDetail({ purchase, flash }: { purchase: Detail; flash: string | null }) {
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

      <SectionCard title="Barang">
        <table className="w-full table-fixed border-collapse">
          <colgroup>
            {[34, 22, 16, 28].map((width, index) => (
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
                      alt={`Nota ${index + 1}`}
                      className="size-full object-cover"
                    />
                  )}
                </span>
                <span className="truncate p-fib-2 text-sm text-muted-foreground group-hover:text-foreground">
                  {receipt.fileName}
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
