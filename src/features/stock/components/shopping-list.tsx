import Link from "next/link";
import { ShoppingCart, PackageCheck } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { ItemIcon } from "@/components/shared/item-icon";
import { SectionCard } from "@/components/shared/section-card";
import { SummaryStrip } from "@/components/shared/summary-strip";
import { bodyCell, headCell, headRow, numberCell } from "@/components/shared/table-styles";
import { formatQuantity, formatRupiah, formatUnit } from "@/lib/format";
import { cn } from "@/lib/utils";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getShoppingList } from "@/server/services/shopping-list";
import { todayKey } from "@/server/time";

const qty = (value: string, unit: string) => formatQuantity(Number(value), formatUnit(unit));

// Menu Stok › Daftar Belanja: barang Gudang Pusat di bawah stok minimum, dengan saran beli sampai
// stok maksimum. Stok minimum dan maksimum diatur di rincian barang (menu Barang).
export async function ShoppingList() {
  const user = await requirePageUser("super_admin");
  const { rows, total, withoutMinimum } = await getShoppingList(db, user, todayKey());

  return (
    <>
      <PageHeader title="Daftar Belanja">
        <Link
          href="/super/stock/purchases/new"
          className="inline-flex h-11 items-center gap-1.5 self-start rounded-lg bg-primary px-fib-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
        >
          <ShoppingCart className="size-4" aria-hidden />
          Catat pembelian
        </Link>
      </PageHeader>
      <SummaryStrip
        label="Ringkasan daftar belanja"
        items={[
          { label: "Barang perlu dibeli", value: `${rows.length} barang` },
          {
            label: "Estimasi biaya",
            value: formatRupiah(Number(total)),
            note: "Menurut harga master hari ini",
          },
          {
            label: "Belum punya stok minimum",
            value: `${withoutMinimum} barang`,
            note: "Atur di rincian barang",
          },
        ]}
      />
      <SectionCard title="Barang Gudang Pusat di bawah minimum">
        {rows.length === 0 ? (
          <EmptyState plain icon={PackageCheck} title="Semua stok Pusat di atas minimum" />
        ) : (
          <>
            <table className="hidden w-full table-fixed border-collapse md:table">
              <colgroup>
                {[30, 11, 15, 14, 14, 16].map((width, index) => (
                  <col key={index} style={{ width: `${width}%` }} />
                ))}
              </colgroup>
              <thead>
                <tr className={headRow}>
                  <th scope="col" className={headCell}>
                    Barang
                  </th>
                  <th scope="col" className={cn(headCell, numberCell)}>
                    Stok
                  </th>
                  <th scope="col" className={cn(headCell, numberCell)}>
                    Minimum / maks.
                  </th>
                  <th scope="col" className={cn(headCell, numberCell)}>
                    Keluar per minggu
                  </th>
                  <th scope="col" className={cn(headCell, numberCell)}>
                    Saran beli
                  </th>
                  <th scope="col" className={cn(headCell, numberCell)}>
                    Estimasi
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.itemId} className="border-b">
                    <td className={bodyCell}>
                      <Link
                        href={`/super/items/${row.itemId}`}
                        className="flex items-center gap-fib-2 hover:underline"
                      >
                        <ItemIcon category={row.category} />
                        <span className="flex min-w-0 flex-col">
                          <span className="truncate font-medium">{row.name}</span>
                          <span className="text-xs text-muted-foreground">{row.code}</span>
                        </span>
                      </Link>
                    </td>
                    <td className={cn(bodyCell, numberCell)}>{qty(row.stock, row.unit)}</td>
                    <td className={cn(bodyCell, numberCell, "text-muted-foreground")}>
                      {qty(row.minStock, row.unit)} /{" "}
                      {row.targetStock ? qty(row.targetStock, row.unit) : "–"}
                    </td>
                    <td className={cn(bodyCell, numberCell, "text-muted-foreground")}>
                      {Number(row.weeklyOut) > 0 ? qty(row.weeklyOut, row.unit) : "–"}
                    </td>
                    <td className={cn(bodyCell, numberCell, "font-semibold")}>
                      {qty(row.suggestion, row.unit)}
                    </td>
                    <td className={cn(bodyCell, numberCell)}>
                      {row.estimate ? formatRupiah(Number(row.estimate)) : "–"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="flex flex-col md:hidden">
              {rows.map((row) => (
                <li
                  key={row.itemId}
                  className="flex items-start justify-between gap-fib-2 border-b py-fib-2 last:border-0"
                >
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="font-medium">{row.name}</span>
                    <span className="text-xs text-muted-foreground">
                      Stok {qty(row.stock, row.unit)} · minimum {qty(row.minStock, row.unit)}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-0.5 text-sm">
                    <span className="font-semibold">Beli {qty(row.suggestion, row.unit)}</span>
                    {row.estimate ? (
                      <span className="text-xs text-muted-foreground">
                        {formatRupiah(Number(row.estimate))}
                      </span>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </SectionCard>
    </>
  );
}
