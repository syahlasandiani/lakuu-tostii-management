import Link from "next/link";
import { PackagePlus } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { pillTabClass } from "@/components/shared/pill-tab";
import { WarehouseTabs } from "@/components/shared/warehouse-tabs";
import { Button } from "@/components/ui/button";
import { StockComparison } from "@/features/stock/components/stock-comparison";
import { StockSummary } from "@/features/stock/components/stock-summary";
import { StockTable } from "@/features/stock/components/stock-table";
import { toStockRows } from "@/features/stock/lib/rows";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getOutletStock, getStockComparison, getSuperStock } from "@/server/dto/stock";
import { warehousesWithoutHistory } from "@/server/services/counts";
import { todayKey } from "@/server/time";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

// Stok saat ini untuk Super Admin: semua gudang, dengan nilai rupiah.
export async function SuperStockOverview({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePageUser("super_admin");
  const { warehouse, q, view, status } = await searchParams;
  const compare = view === "compare";
  // Kata kunci dari pencarian di bilah atas.
  const initialQuery = typeof q === "string" ? q : "";

  const warehouses = await db.warehouse.findMany({ orderBy: [{ type: "asc" }, { id: "asc" }] });
  const active = warehouses.find((item) => String(item.id) === warehouse) ?? warehouses[0];
  const [stock, withoutHistory] = await Promise.all([
    getSuperStock(db, user, active.id, todayKey()),
    warehousesWithoutHistory(db),
  ]);
  const rows = toStockRows(stock);

  return (
    <>
      <PageHeader title="Stok" description={active.name}>
        {/* Hanya muncul selama masih ada gudang tanpa riwayat stok (persiapan go-live). */}
        {withoutHistory.length > 0 ? (
          <Button asChild variant="outline" className="h-11 px-fib-2">
            <Link href="/super/stock/opening">
              <PackagePlus aria-hidden />
              Atur Stok Awal
            </Link>
          </Button>
        ) : null}
        <WarehouseTabs
          warehouses={warehouses.map((item) => ({
            key: String(item.id),
            name: item.name,
            central: item.type === "central",
          }))}
          active={String(active.id)}
          basePath="/super/stock"
          query={compare ? { view: "compare" } : undefined}
        />
      </PageHeader>
      <nav aria-label="Tampilan stok" className="flex flex-wrap gap-fib-1">
        <Link
          href={`/super/stock?warehouse=${active.id}`}
          aria-current={compare ? undefined : "page"}
          className={pillTabClass(!compare)}
        >
          Stok Terkini
        </Link>
        <Link
          href={`/super/stock?warehouse=${active.id}&view=compare`}
          aria-current={compare ? "page" : undefined}
          className={pillTabClass(compare)}
        >
          Perbandingan 3 Hari
        </Link>
      </nav>
      {compare ? (
        <StockComparison {...await getStockComparison(db, user, active.id, todayKey())} />
      ) : (
        <>
          <StockSummary rows={rows} showValue />
          {/* key: pencarian, filter, dan halaman kembali ke awal saat gudang atau kata kunci diganti */}
          <StockTable
            key={`${active.id}:${initialQuery}:${status}`}
            rows={rows}
            initialQuery={initialQuery}
            initialStatus={status === "restock" ? "restock" : "all"}
            warehouseName={active.name}
            showValue
          />
        </>
      )}
    </>
  );
}

// Stok untuk admin outlet: hanya gudang usahanya, tanpa harga dan nilai.
export async function OutletStockOverview() {
  const user = await requirePageUser("outlet_admin");
  const rows = toStockRows(await getOutletStock(db, user, user.warehouseId!, todayKey()));

  return (
    <>
      <PageHeader title="Stok" description={user.warehouseName ?? undefined} />
      <StockSummary rows={rows} showValue={false} />
      <StockTable rows={rows} warehouseName={user.warehouseName ?? "outlet"} showValue={false} />
    </>
  );
}

export function StockOverviewSkeleton() {
  return (
    <div className="flex animate-pulse flex-col gap-fib-3" aria-hidden>
      <div className="h-11 w-56 rounded-lg bg-black/5" />
      <div className="h-32 rounded-xl bg-black/5" />
      <div className="h-96 rounded-xl bg-black/5" />
    </div>
  );
}
