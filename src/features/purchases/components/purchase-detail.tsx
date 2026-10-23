import Link from "next/link";
import { ArrowLeft, CircleCheck, FileText, Lock, Pencil } from "lucide-react";

import { cardClass, SectionCard } from "@/components/shared/section-card";
import { ReimburseBadge } from "@/features/purchases/components/purchase-list";
import { formatDateKey, formatQuantity, formatRupiah, formatUnit } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PurchaseDetail as Detail } from "@/server/services/purchase-queries";

const headCell =
  "h-[3.4375rem] px-fib-2 text-left text-xs font-medium first:rounded-l-lg last:rounded-r-lg";
const bodyCell = "h-14 px-fib-2 text-sm";

export function PurchaseDetail({ purchase, justSaved }: { purchase: Detail; justSaved: boolean }) {
  const difference = Number(purchase.totalAmount) - Number(purchase.totalMasterValue);

  return (
    <>
      <Link
        href="/super/stock/purchases"
        className="inline-flex items-center gap-1.5 self-start text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Semua pembelian
      </Link>
      {justSaved ? (
        <p
          role="status"
          className="flex items-center gap-fib-1 rounded-xl bg-emerald-50 p-fib-2 text-sm font-medium text-emerald-800"
        >
          <CircleCheck className="size-5 shrink-0" aria-hidden />
          Pembelian tersimpan. Stok gudang tujuan sudah bertambah.
        </p>
      ) : null}

      <div className="flex flex-col gap-fib-2 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl">Pembelian {formatDateKey(purchase.date)}</h1>
          <p className="text-sm text-muted-foreground">
            Ditalangi {purchase.paidBy} · dicatat {purchase.createdBy}
            {purchase.note ? ` · ${purchase.note}` : ""}
          </p>
        </div>
        {purchase.reimbursed ? (
          <p className="inline-flex items-center gap-1.5 self-start rounded-lg bg-surface px-fib-2 py-fib-1 text-sm text-muted-foreground">
            <Lock className="size-4" aria-hidden />
            Terkunci karena reimburse sudah dibayar
          </p>
        ) : (
          <Link
            href={`/super/stock/purchases/${purchase.id}/edit`}
            className="inline-flex h-11 items-center gap-1.5 self-start rounded-lg border bg-card px-fib-2 text-sm font-medium shadow-xs transition-colors hover:bg-surface"
          >
            <Pencil className="size-4" aria-hidden />
            Ubah pembelian
          </Link>
        )}
      </div>

      <section aria-label="Ringkasan" className="grid gap-fib-2 sm:grid-cols-3">
        <div className={cn(cardClass, "flex flex-col gap-1 p-fib-3")}>
          <p className="text-sm text-muted-foreground">Total nota (uang keluar)</p>
          <p className="text-xl font-semibold">{formatRupiah(Number(purchase.totalAmount))}</p>
          <ReimburseBadge reimbursed={purchase.reimbursed} />
        </div>
        <div className={cn(cardClass, "flex flex-col gap-1 p-fib-3")}>
          <p className="text-sm text-muted-foreground">Nilai menurut harga master</p>
          <p className="text-xl font-semibold">{formatRupiah(Number(purchase.totalMasterValue))}</p>
          <p className="text-xs text-muted-foreground">Dipakai untuk nilai stok</p>
        </div>
        <div className={cn(cardClass, "flex flex-col gap-1 p-fib-3")}>
          <p className="text-sm text-muted-foreground">Selisih nota dan master</p>
          <p className="text-xl font-semibold">
            {difference > 0 ? "+" : ""}
            {formatRupiah(difference)}
          </p>
          <p className="text-xs text-muted-foreground">
            Bila sering lebih mahal, harga master perlu diperbarui
          </p>
        </div>
      </section>

      <SectionCard title="Nota">
        <ul className="grid gap-fib-2 sm:grid-cols-2 xl:grid-cols-3">
          {purchase.receipts.map((receipt) => (
            <li key={receipt.id}>
              <a
                href={`/api/receipts/${receipt.id}`}
                target="_blank"
                rel="noreferrer"
                className="group flex flex-col overflow-hidden rounded-lg border transition-shadow hover:shadow-md"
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
            {[34, 20, 16, 15, 15].map((width, index) => (
              <col key={index} style={{ width: `${width}%` }} />
            ))}
          </colgroup>
          <thead>
            <tr className="bg-surface">
              <th scope="col" className={headCell}>
                Barang
              </th>
              <th scope="col" className={headCell}>
                Gudang tujuan
              </th>
              <th scope="col" className={headCell}>
                Jumlah
              </th>
              <th scope="col" className={headCell}>
                Harga master
              </th>
              <th scope="col" className={headCell}>
                Nilai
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
                <td className={bodyCell}>
                  {formatQuantity(Number(line.quantity), formatUnit(line.unit))}
                </td>
                <td className={bodyCell}>
                  {line.pricePerUnit
                    ? `${formatRupiah(Number(line.pricePerUnit))} / ${formatUnit(line.unit)}`
                    : "-"}
                </td>
                <td className={bodyCell}>
                  {line.masterValue ? formatRupiah(Number(line.masterValue)) : "-"}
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
                <span className="text-xs text-muted-foreground">Ke {line.warehouse}</span>
              </span>
              <span className="flex shrink-0 flex-col items-end">
                <span className="font-medium">
                  {formatQuantity(Number(line.quantity), formatUnit(line.unit))}
                </span>
                <span className="text-xs text-muted-foreground">
                  {line.masterValue ? formatRupiah(Number(line.masterValue)) : "-"}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </SectionCard>
    </>
  );
}
