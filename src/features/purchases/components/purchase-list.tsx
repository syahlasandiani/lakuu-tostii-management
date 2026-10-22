import Link from "next/link";
import { ArrowRight, Download, Plus, ReceiptText } from "lucide-react";

import { AutoSubmitForm } from "@/components/shared/auto-submit-form";
import { EmptyState } from "@/components/shared/empty-state";
import { cardClass, SectionCard } from "@/components/shared/section-card";
import { MonthForm } from "@/features/finance/components/month-form";
import { formatDateKey, formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PurchaseListRow } from "@/server/services/purchase-queries";

const headCell =
  "h-[3.4375rem] px-fib-2 text-left text-xs font-medium first:rounded-l-lg last:rounded-r-lg";
const bodyCell = "h-[4.25rem] px-fib-2 text-sm";

export function ReimburseBadge({ reimbursed }: { reimbursed: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-full px-fib-2 text-xs font-medium whitespace-nowrap",
        reimbursed ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700",
      )}
    >
      <span
        className={cn("size-1.5 rounded-full", reimbursed ? "bg-emerald-600" : "bg-amber-500")}
        aria-hidden
      />
      {reimbursed ? "Sudah dibayar" : "Belum dibayar"}
    </span>
  );
}

function itemsLabel(row: PurchaseListRow) {
  const more = row.itemCount - 2;
  return more > 0 ? `${row.itemSummary} +${more} lainnya` : row.itemSummary;
}

type PurchaseListProps = {
  rows: PurchaseListRow[];
  month: string;
  monthLabel: string;
  payers: { id: number; name: string }[];
  payer: string;
};

export function PurchaseList({ rows, month, monthLabel, payers, payer }: PurchaseListProps) {
  const total = rows.reduce((sum, row) => sum + Number(row.totalAmount), 0);
  const unpaid = payers.map((person) => ({
    name: person.name,
    amount: rows
      .filter((row) => row.paidBy === person.name && !row.reimbursed)
      .reduce((sum, row) => sum + Number(row.totalAmount), 0),
  }));

  return (
    <>
      <div className="flex flex-col gap-fib-2 lg:flex-row lg:items-center lg:justify-between">
        <h1 className="text-xl">Pembelian</h1>
        <div className="flex flex-wrap gap-fib-1">
          <a
            href={`/api/export?type=purchases&month=${month}`}
            className="inline-flex h-11 items-center gap-1.5 rounded-lg border bg-card px-fib-2 text-sm font-medium shadow-xs transition-colors hover:bg-surface"
          >
            <Download className="size-4" aria-hidden />
            Unduh rekap {monthLabel}
          </a>
          <Link
            href="/super/stock/purchases/new"
            className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-primary px-fib-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
          >
            <Plus className="size-4" aria-hidden />
            Catat pembelian
          </Link>
        </div>
      </div>

      <section aria-label="Ringkasan pembelian" className="grid gap-fib-2 sm:grid-cols-3">
        <div className={cn(cardClass, "flex flex-col gap-1 p-fib-3")}>
          <p className="text-sm text-muted-foreground">Total nota {monthLabel}</p>
          <p className="text-xl font-semibold">{formatRupiah(total)}</p>
          <p className="text-xs text-muted-foreground">{rows.length} pembelian</p>
        </div>
        {unpaid.map((person) => (
          <div key={person.name} className={cn(cardClass, "flex flex-col gap-1 p-fib-3")}>
            <p className="text-sm text-muted-foreground">Belum direimburse, {person.name}</p>
            <p className="text-xl font-semibold">{formatRupiah(person.amount)}</p>
            <p className="text-xs text-muted-foreground">Dari pembelian {monthLabel}</p>
          </div>
        ))}
      </section>

      <SectionCard>
        <div className="flex flex-wrap items-end gap-fib-2">
          <MonthForm
            action="/super/stock/purchases"
            month={month}
            hidden={payer ? { payer: payer } : undefined}
          />
          <AutoSubmitForm
            action="/super/stock/purchases"
            className="flex flex-wrap items-end gap-fib-1"
          >
            <input type="hidden" name="month" value={month} />
            <label className="flex flex-col gap-fib-1 text-sm font-medium">
              Dibayar oleh
              <select
                name="payer"
                defaultValue={payer}
                className="h-11 rounded-lg border border-input bg-card px-fib-2 text-sm shadow-xs"
              >
                <option value="">Semua</option>
                {payers.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                  </option>
                ))}
              </select>
            </label>
          </AutoSubmitForm>
        </div>

        {rows.length === 0 ? (
          <EmptyState
            plain
            icon={ReceiptText}
            title="Belum ada pembelian"
            description={`Tidak ada pembelian tercatat untuk ${monthLabel}.`}
          />
        ) : (
          <>
            <table className="hidden w-full table-fixed border-collapse lg:table">
              <colgroup>
                {[13, 29, 16, 12, 14, 13, 3].map((width, index) => (
                  <col key={index} style={{ width: `${width}%` }} />
                ))}
              </colgroup>
              <thead>
                <tr className="bg-surface">
                  <th scope="col" className={headCell}>
                    Tanggal
                  </th>
                  <th scope="col" className={headCell}>
                    Barang
                  </th>
                  <th scope="col" className={headCell}>
                    Gudang tujuan
                  </th>
                  <th scope="col" className={headCell}>
                    Dibayar oleh
                  </th>
                  <th scope="col" className={headCell}>
                    Total nota
                  </th>
                  <th scope="col" className={headCell}>
                    Reimburse
                  </th>
                  <th scope="col" className={headCell}>
                    <span className="sr-only">Detail</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.id}
                    className="relative border-b transition-colors hover:bg-surface/60"
                  >
                    <td className={bodyCell}>{formatDateKey(row.date)}</td>
                    <td className={cn(bodyCell, "truncate")}>{itemsLabel(row)}</td>
                    <td className={cn(bodyCell, "truncate")}>{row.warehouses.join(", ")}</td>
                    <td className={bodyCell}>{row.paidBy}</td>
                    <td className={bodyCell}>
                      {formatRupiah(Number(row.totalAmount))}
                      <span className="block text-xs text-muted-foreground">
                        {row.receiptCount} nota
                      </span>
                    </td>
                    <td className={bodyCell}>
                      <ReimburseBadge reimbursed={row.reimbursed} />
                    </td>
                    <td className={bodyCell}>
                      {/* Seluruh baris bisa diklik lewat tautan yang membentang. */}
                      <Link
                        href={`/super/stock/purchases/${row.id}`}
                        aria-label={`Detail pembelian ${formatDateKey(row.date)}`}
                        className="after:absolute after:inset-0"
                      >
                        <ArrowRight className="size-4 text-muted-foreground" aria-hidden />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <ul className="flex flex-col lg:hidden">
              {rows.map((row) => (
                <li key={row.id} className="border-b first:pt-0">
                  <Link
                    href={`/super/stock/purchases/${row.id}`}
                    className="flex items-start justify-between gap-fib-2 py-fib-2"
                  >
                    <span className="flex min-w-0 flex-col gap-0.5 leading-tight">
                      <span className="truncate font-medium">{itemsLabel(row)}</span>
                      <span className="text-xs text-muted-foreground">
                        {formatDateKey(row.date)} · {row.paidBy} · {row.warehouses.join(", ")}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-fib-1">
                      <span className="font-medium">{formatRupiah(Number(row.totalAmount))}</span>
                      <ReimburseBadge reimbursed={row.reimbursed} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </SectionCard>
    </>
  );
}
