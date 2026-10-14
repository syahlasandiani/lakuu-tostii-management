import Link from "next/link";
import { ArrowRight, PackageCheck } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { ItemIcon } from "@/components/shared/item-icon";
import { SectionCard } from "@/components/shared/section-card";
import { StockStatusBadge } from "@/features/stock/components/stock-status-badge";
import type { StockRow } from "@/features/stock/types";
import { formatQuantity } from "@/lib/format";
import { cn } from "@/lib/utils";

const headCell =
  "h-[3.4375rem] px-fib-2 text-left text-xs font-medium first:rounded-l-lg last:rounded-r-lg";
const bodyCell = "h-[4.25rem] px-fib-2 text-sm";

type RestockTableProps = {
  rows: StockRow[];
  stockHref: string;
};

// Barang yang stoknya di bawah minimum atau habis.
export function RestockTable({ rows, stockHref }: RestockTableProps) {
  return (
    <SectionCard
      title="Perlu diisi ulang"
      action={
        <Link
          href={stockHref}
          className="inline-flex h-10 items-center gap-1.5 rounded-lg border bg-card px-fib-2 text-sm font-medium shadow-xs transition-colors hover:bg-surface"
        >
          Lihat semua stok
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      }
    >
      {rows.length === 0 ? (
        <EmptyState
          plain
          icon={PackageCheck}
          title="Semua stok aman"
          description="Tidak ada barang di bawah batas minimum."
        />
      ) : (
        <>
          <table className="hidden w-full table-fixed border-collapse md:table">
            {/* Kolom terbagi rata dan semuanya rata kiri, supaya jarak antar kolom seragam. */}
            <colgroup>
              <col className="w-[34%]" />
              <col className="w-[22%]" />
              <col className="w-[22%]" />
              <col className="w-[22%]" />
            </colgroup>
            <thead>
              <tr className="bg-surface">
                <th scope="col" className={headCell}>
                  Barang
                </th>
                <th scope="col" className={headCell}>
                  Stok
                </th>
                <th scope="col" className={headCell}>
                  Minimum
                </th>
                <th scope="col" className={headCell}>
                  Status
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.code}
                  className="border-b transition-colors last:border-0 hover:bg-surface/60"
                >
                  <td className={bodyCell}>
                    <div className="flex items-center gap-fib-2">
                      <ItemIcon category={row.category} />
                      <div>
                        <p className="font-medium">{row.name}</p>
                        <p className="text-xs text-muted-foreground">{row.category}</p>
                      </div>
                    </div>
                  </td>
                  <td className={bodyCell}>{formatQuantity(row.quantity, row.baseUnit)}</td>
                  <td className={cn(bodyCell, "text-muted-foreground")}>
                    {formatQuantity(row.minStock, row.baseUnit)}
                  </td>
                  <td className={bodyCell}>
                    <StockStatusBadge status={row.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <ul className="flex flex-col md:hidden">
            {rows.map((row) => (
              <li
                key={row.code}
                className="flex items-center justify-between gap-fib-2 border-b py-fib-2 first:pt-0 last:border-0 last:pb-0"
              >
                <div className="flex min-w-0 items-center gap-fib-2">
                  <ItemIcon category={row.category} />
                  <div className="min-w-0 leading-tight">
                    <p className="truncate font-medium">{row.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatQuantity(row.quantity, row.baseUnit)} dari minimum{" "}
                      {formatQuantity(row.minStock, row.baseUnit)}
                    </p>
                  </div>
                </div>
                <StockStatusBadge status={row.status} />
              </li>
            ))}
          </ul>
        </>
      )}
    </SectionCard>
  );
}
