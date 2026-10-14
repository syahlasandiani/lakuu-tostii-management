import { PageHeader } from "@/components/layout/page-header";
import { WarehouseTabs } from "@/components/shared/warehouse-tabs";
import { StockSummary } from "@/features/stock/components/stock-summary";
import { StockTable } from "@/features/stock/components/stock-table";
import { toStockRows } from "@/features/stock/lib/rows";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getOutletStock, getSuperStock } from "@/server/dto/stock";
import { todayKey } from "@/server/time";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

// Stok saat ini untuk Super Admin: semua gudang, dengan nilai rupiah.
export async function SuperStockOverview({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePageUser("super_admin");
  const { warehouse, q } = await searchParams;
  // Kata kunci dari pencarian di bilah atas.
  const initialQuery = typeof q === "string" ? q : "";

  const warehouses = await db.warehouse.findMany({ orderBy: [{ type: "asc" }, { id: "asc" }] });
  const active = warehouses.find((item) => String(item.id) === warehouse) ?? warehouses[0];
  const rows = toStockRows(await getSuperStock(db, user, active.id, todayKey()));

  return (
    <>
      <PageHeader title={`Stok ${active.name}`}>
        <WarehouseTabs
          warehouses={warehouses.map((item) => ({
            key: String(item.id),
            name: item.name,
            central: item.type === "central",
          }))}
          active={String(active.id)}
          basePath="/super/stock"
        />
      </PageHeader>
      <StockSummary rows={rows} showValue />
      {/* key: pencarian, filter, dan halaman kembali ke awal saat gudang atau kata kunci diganti */}
      <StockTable
        key={`${active.id}:${initialQuery}`}
        rows={rows}
        initialQuery={initialQuery}
        warehouseName={active.name}
        showValue
      />
    </>
  );
}

// Stok untuk admin outlet: hanya gudang usahanya, tanpa harga dan nilai.
export async function OutletStockOverview() {
  const user = await requirePageUser("outlet_admin");
  const rows = toStockRows(await getOutletStock(db, user, user.warehouseId!, todayKey()));

  return (
    <>
      <PageHeader title={`Stok ${user.warehouseName}`} />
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
